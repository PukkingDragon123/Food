"""The sliding paper doors the side panels are made of: a walnut frame with pegged corners (cut in nine by the window), and a strip of kumiko lattice with the light behind it.
python3 scripts/art/frames.py <out>"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from kit import *
from rail import pic   # the same walnut
OUT = sys.argv[1]; WAL = os.path.join(ROOT, '../public/assets/ui/bed_walnut.webp')
def frame():
    fresh(); s = scene(480, 480, 64, True, (.9, .92, 1), .5, 0, look='AgX - Punchy'); lie = pic(mat('#201010', .40), WAL, 1.5, 0, .80); up = pic(mat('#202020', .40), WAL, 1.5, 90, .80); br = mat('#d9a441', .24, 1); B = .115
    for z in (-1, 1): box(0, 0, z * (1 - B / 2), 2 - 2 * B + .004, .12, B, up, .016)
    for x in (-1, 1): box(x * (1 - B / 2), 0, 0, B, .13, 2, lie, .016)
    for x in (-1, 1):
        for z in (-1, 1): cyl(x * (1 - B / 2), -.066, z * (1 - B / 2), .019, .02, br, .004, (90, 0, 0))
    for x in (-1, 1): box(x * (1 - B - .008), .02, 0, .016, .06, 2 - 2 * B, mat('#2a170b', .5), .004)
    for z in (-1, 1): box(0, .02, z * (1 - B - .008), 2 - 2 * B, .06, .016, mat('#2a170b', .5), .004)
    light('AREA', (-1.6, -2.6, 2.6), (0, 0, 0), 150, 1.2, (1, .90, .74)); light('AREA', (2, -2, -1), (0, 0, 0), 20, 1.4, (.7, .82, 1)); camera((0, -5, 0), (0, 0, 0), 80, 2.0); shot(OUT + '/frame.png')
def kumiko():
    """One period of the hemp-leaf lattice; it repeats sideways."""
    h = math.sqrt(3); fresh(); s = scene(120, 208, 96, False, (.9, .85, .8), .25, 0, look='None', view='Standard'); w = mat('#8a5a30', .5); thin = mat('#c08d57', .5)
    def bar(a, b, t, d, m): L = math.dist(a, b); an = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])); box((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, L, d, t, m, .008, (0, -an, 0), 1)
    P = [(x, z * h / 2) for x, z in ((0, 0), (1, 0), (.5, 1), (1.5, 1), (-.5, 1), (0, 2), (1, 2))]; T = [(0, 1, 2), (1, 3, 2), (0, 2, 4), (4, 2, 5), (2, 6, 5), (2, 3, 6)]
    seen = set(); once = lambda a, b, *r: (lambda k: None if k in seen else (seen.add(k), bar(a, b, *r)))(tuple(sorted((round(v[0], 3), round(v[1], 3)) for v in (a, b))))
    for dx in (-1, 0, 1):
        for t in T:
            q = [(P[i][0] - .5 + dx, P[i][1] - h / 2) for i in t]; c = (sum(p[0] for p in q) / 3, sum(p[1] for p in q) / 3); [once(q[i], q[(i + 1) % 3], .062, .16, w) for i in range(3)]; [bar(p, c, .034, .11, thin) for p in q]
    bpy.ops.mesh.primitive_plane_add(size=9, location=(0, .16, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(mat('#ffe2b0', .9, glow=1.6)); light('AREA', (-1.2, -2, 1.8), (0, 0, 0), 60, .8, (1, .9, .75)); camera((0, -5, 0), (0, 0, 0), 80, h); bpy.context.scene.camera.data.sensor_fit = 'VERTICAL'; shot(OUT + '/kumiko.png')
def pushpin():
    fresh(); scene(96, 112, 64, True, (.9, .92, 1), .7, 0, look='AgX - Punchy'); m = mat('#d8341c', .22, coat=.8); st = mat('#d8d8d8', .2, 1); o = [cyl(0, 0, .30, .055, .18, m, .02), cyl(0, 0, .42, .17, .06, m, .025), cyl(0, 0, .20, .15, .05, m, .02), cyl(0, 0, .30, .10, .16, m, .03, top=.07), cyl(0, 0, .07, .012, .22, st, .002)]; group(o, (0, 0, 0), (26, 18, 0), 1); light('AREA', (-1, -1.6, 1.8), (0, 0, .25), 34, .5, (1, .95, .88)); light('AREA', (1.4, -.6, .4), (0, 0, .2), 6, .6, (.7, .82, 1)); camera((0, -4, 1.0), (.03, 0, .22), 80, .60); shot(OUT + '/pushpin.png')
for f in sys.argv[2:] or ['frame', 'kumiko', 'pushpin']: globals()[f]()
