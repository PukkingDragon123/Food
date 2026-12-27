"""The little Clawds: one small body they all share, a sash, ten hats and the tools they work with. Everything stands on y = 0 at his own scale and is made small in the window. python3 scripts/art/brood.py [--look out] -> art/brood.glb"""
import bpy, numpy as np, math, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from sew import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); OUT = os.path.join(ROOT, 'art/brood.glb'); S = .014
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def rbox(x, y, cx, cy, hx, hy, r): qx, qy = np.abs(x - cx) - hx + r, np.abs(y - cy) - hy + r; return np.minimum(np.maximum(qx, qy), 0) + np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - r
def pillow(d2, z, H, R): t = np.minimum(-d2 / R, 1); return (np.sqrt((1 - t) ** 2 + (z / H) ** 2) - 1) * np.minimum(R, H)
bpy.ops.wm.read_factory_settings(use_empty=True)
# ---- the body: rounder than his, with a big face, stubs for arms and four short feet
def torso(X, Y, Z, o=0): H = .30 + .035 * np.exp(-((X / .30) ** 2 + ((Y - .40) / .26) ** 2)); return pillow(rbox(X, Y, 0, .505, .400, .365, .205) - o, Z, H + o, .26)
def body(X, Y, Z):
    f = torso(X, Y, Z)
    for s in (-1, 1): f = smin(f, pillow(rbox(X, Y, s * .455, .440, .125, .115, .095), Z, .130, .11), .06)
    for c in (-.262, -.088, .088, .262): f = smin(f, pillow(rbox(X, Y, c, .130, .078, .130, .072), Z, .135, .078), .035)
    return f
B = thin(smooth(mesh('body', *field(body, (-.68, -.06, -.42), (.68, .98, .42), S, 1.0)), 3), 2600)
def rig(o, arms=True, legs=True):
    p = np.array([v.co[:] for v in o.data.vertices]); ax = np.abs(p[:, 0]); a = ss(.36, .46, ax) * ss(.27, .36, p[:, 1]) * ss(.62, .52, p[:, 1]) if arms else np.zeros(len(p)); l = ss(.21, .09, p[:, 1]) if legs else np.zeros(len(p))
    for k, d in (('_ARM', a), ('_LEG', l)): at = o.data.attributes.new(k, 'FLOAT', 'POINT'); at.data.foreach_set('value', d.astype(np.float32))
rig(B)
def sash(X, Y, Z): e = .018 + .006 * np.sin(Y * 160); f = np.maximum(np.maximum(torso(X, Y, Z, e), -torso(X, Y, Z, -.012)), np.maximum(Y - .355, .225 - Y)); return f
sa = thin(smooth(mesh('sash', *field(sash, (-.50, .18, -.42), (.50, .41, .42), .0115, .7)), 1), 1500); rig(sa, False, False)
def knot(X, Y, Z):
    ell = lambda cx, cy, cz, rx, ry, rz: (np.sqrt(((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 + ((Z - cz) / rz) ** 2) - 1) * min(rx, ry, rz)
    def loop(s): u = (X - s * .085) * math.cos(.5 * s) + (Y - .315) * math.sin(.5 * s); v = -(X - s * .085) * math.sin(.5 * s) + (Y - .315) * math.cos(.5 * s); return (np.sqrt((u / .085) ** 2 + (v / (.030 + .32 * np.abs(u + s * .085))) ** 2 + ((Z + .375) / .036) ** 2) - 1) * .030
    def tail(s): u = X - s * (.035 + (.30 - Y) * .45); return np.maximum(np.maximum(np.abs(u) - .034, np.abs(Z + .355) - .012), np.maximum(Y - .31, .175 + .05 * np.abs(u) * s * 4 - Y))
    return np.minimum(np.minimum(np.minimum(loop(-1), loop(1)), np.minimum(tail(-1), tail(1))), ell(0, .305, -.390, .034, .042, .034))
kn = thin(smooth(mesh('knot', *field(knot, (-.24, .12, -.46), (.24, .44, -.28), .0095, .7)), 1), 700); rig(kn, False, False)
hats, tools = [], []
def H(n, *a, **k): o = made(f'hat{n}_{len([1 for x in hats if x.name.startswith(f"hat{n}_")])}', *a, **k); hats.append(o); return o
def G(n, *a, **k): o = made(f'{n}_{len([1 for x in tools if x.name.startswith(n + "_")])}', *a, **k); tools.append(o); return o
arc = lambda r0, y0, r1, y1, a0, a1, n: [(r0 + r1 * math.cos(a), y0 + y1 * math.sin(a)) for a in np.linspace(a0, a1, n)]
def torus(R, r, y, n=32, k=8, wob=None): v, f, uv = lathe([(R + r * math.cos(a), y + r * math.sin(a)) for a in np.linspace(0, T, k + 1)], n, wob); return v, f, uv
# 0 a bobble hat, ribbed
rib = lambda A, I, r, y: (r * (1 + .022 * np.cos(A * 26)), y); H(0, [lathe(arc(0, .06, .235, .235, 0, math.pi / 2 - .02, 10), 78, rib)], 'knit', '#d95a48'); H(0, [lathe([(.225, .0), (.258, .004), (.268, .03), (.268, .07), (.255, .095), (.232, .098)], 78, lambda A, I, r, y: (r * (1 + .030 * np.cos(A * 26)), y))], 'knit', '#f0e2c6'); H(0, [ball(0, .335, 0, .082, 16)], 'teddy', '#f0e2c6')
# 1 a straw hat, plaited in rounds
ring = lambda A, I, r, y: (r, y + .010 * np.sin(A * 2 + .5) * np.clip((r - .22) / .2, 0, 1) + .0030 * np.sin(r * 210)); H(1, [lathe([(.40, .012), (.405, .020), (.34, .022), (.28, .024), (.225, .030), (.214, .09), (.196, .145), (.15, .176), (.08, .188), (.002, .190)], 44, ring)], 'reed', '#e2bf72'); H(1, [lathe([(.222, .034), (.232, .036), (.226, .078), (.214, .080)], 44)], 'felt', '#7a3f22')
# 2 a sprout: two felt leaves on a stalk
def leaf(L, W, bend, at, r, n=12):
    u = np.linspace(0, 1, n + 1); V, F = [], []
    for i, t in enumerate(u):
        w = W * math.sin(math.pi * min(1, t * .94 + .06)) ** .75 * (1 - .25 * t); y = bend * math.sin(t * math.pi * .9); V += [(-w, y + .22 * w, t * L), (-w * .5, y + .05 * w, t * L), (0, y, t * L), (w * .5, y + .05 * w, t * L), (w, y + .22 * w, t * L)]
    F = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(n) for j in range(4)]; return put(V, at, r), F
H(2, [leaf(.34, .105, .10, (.0, .115, 0), (-.25, 1.35, 0)), leaf(.28, .09, .09, (.0, .115, 0), (-.50, -1.75, 0))], 'felt', '#a9c069', solid=.014); H(2, [(lambda q: (q[0], q[1]))(tube(np.stack([.02 * np.sin(np.linspace(0, 2, 8)), np.linspace(-.05, .125, 8), 0 * np.linspace(0, 1, 8)], 1), .017, 8)), torus(.085, .022, .008, 24, 8)[:2]], 'felt', '#6f8a3c')
# 3 a sailor's cap
H(3, [lathe([(.205, .0), (.212, .05), (.200, .105), (.150, .140), (.07, .155), (.002, .158)], 36), lathe([(.212, .006), (.262, .022), (.290, .070), (.300, .112), (.290, .116), (.272, .075), (.236, .034)], 36)], 'cotton', '#f4ecdb'); H(3, [torus(.2985, .0065, .088, 40, 6, lambda A, I, r, y: (r, y))[:2], torus(.3035, .0055, .104, 40, 6)[:2]], 'thread', '#24507a')
# 4 folded newspaper
def boat():
    w, h, d = .36, .30, .135; a = [(-w, .0, 0), (0, h, 0), (w, .0, 0)]; V = [(-w, .035, 0), (-.0, .0, d), (w, .035, 0), (0, h, .0), (0, .0, -d), (-w * .98, .11, .0), (0, .095, d * 1.10), (w * .98, .11, 0), (0, .095, -d * 1.10)]
    return V, [(0, 1, 3), (1, 2, 3), (2, 4, 3), (4, 0, 3), (0, 1, 6, 5), (1, 2, 7, 6), (2, 4, 8, 7), (4, 0, 5, 8)]
q = H(4, [boat()], 'paper', '#eee6d2', solid=.007)
for p in q.data.polygons: p.use_smooth = False
# 5 a headband with its knot
tw = lambda A, I, r, y: (r + .010 * np.sin(A * 9 + I * 1.3), y + .006 * np.sin(A * 9)); H(5, [torus(.345, .034, -.090, 54, 9, lambda A, I, r, y: (np.hypot(r * np.sin(A) * 1.05, r * np.cos(A) * .86) + .008 * np.sin(A * 22 + I * 1.6), y + .010 * np.cos(A * 2)))[:2], ball(.30, -.06, .165, .048, 12), (put(leaf(.17, .036, .01, (0, 0, 0), (0, 0, 0), 6)[0], (.32, -.05, .17), (-.75, 1.0, .2)), leaf(.17, .036, .01, (0, 0, 0), (0, 0, 0), 6)[1]), (put(leaf(.16, .036, .01, (0, 0, 0), (0, 0, 0), 6)[0], (.32, -.06, .17), (.55, .8, -.3)), leaf(.17, .036, .01, (0, 0, 0), (0, 0, 0), 6)[1])], 'cotton', '#f4ecdb')
# 6 a beret
H(6, [lathe([(.175, .0), (.190, .006), (.186, .030), (.250, .045), (.292, .075), (.285, .115), (.21, .150), (.10, .166), (.002, .168)], 40, lambda A, I, r, y: (r * (1 + .07 * np.sin(A + .6) * (I > 2)), y + .024 * np.sin(A - .5) * (r / .29) * (I > 2) + .004 * np.sin(A * 5) * (I > 2))), tube([(0, .160, 0), (.004, .185, .002), (.014, .212, .004)], .011, 7)], 'felt', '#e9b24a')
# 7 a big bow
def bow(X, Y, Z):
    def loop(s): u = X * s - .135; w = .040 + .52 * np.clip(u + .12, 0, .3) * ss(.17, .10, u); return (np.sqrt((u / .150) ** 2 + ((Y - .11 - .10 * u) / w) ** 2 + (Z / (.050 + .10 * np.clip(u, 0, .1))) ** 2) - 1) * .042 + .0045 * np.sin(np.arctan2(Y - .11, u + .16) * 13)
    return np.minimum(np.minimum(loop(-1), loop(1)), (np.sqrt((X / .046) ** 2 + ((Y - .11) / .060) ** 2 + (Z / .066) ** 2) - 1) * .046)
q = thin(smooth(mesh('bow', *field(bow, (-.34, -.06, -.14), (.34, .30, .14), .011, .7)), 1), 1100); vv = np.array([v.co[:] for v in q.data.vertices]); H(7, [(vv, [tuple(p.vertices) for p in q.data.polygons])], 'cotton', '#fbf0e2'); bpy.data.objects.remove(q, do_unlink=True)
# 8 an acorn's cup
H(8, [lathe([(.250, -.010), (.292, .004), (.300, .040), (.275, .095), (.215, .145), (.12, .176), (.002, .186)], 60, lambda A, I, r, y: (r * (1 + .020 * np.cos(A * 16 + I * math.pi)), y))], 'boucle', '#8a5b34'); H(8, [tube([(0, .175, 0), (.006, .215, .0), (.028, .262, .0)], [.026, .020, .023], 8)], 'wood', '#5d3b20')
# 9 a small chef's hat
def tq(A, I, r, y): k = np.clip((y - .10) / .06, 0, 1); return r * (1 + .055 * np.cos(A * 13 + .8 * np.sin(A * 3)) * k + .04 * np.sin(A * 2) * k), y + .012 * np.sin(A * 2 + 1) * k
H(9, [lathe([(.170, .0), (.176, .004), (.178, .095), (.172, .100), (.215, .125), (.262, .180), (.262, .235), (.205, .285), (.10, .300), (.002, .292)], 78, tq)], 'cotton', '#fbf6ec'); H(9, [torus(.1785, .0045, .012, 40, 5)[:2], torus(.1795, .0045, .088, 40, 5)[:2]], 'thread', '#c65a34')
# ---- the tools, each about the point where it is held
G('book', [block(-.105, 0, 0, .20, .018, .27, .006), block(.105, 0, 0, .20, .018, .27, .006), block(0, -.004, 0, .03, .016, .27, .005)], 'felt', '#8a3b2c')
def pages(s): u = np.linspace(0, 1, 7); p = [(s * (.006 + t * .185), .010 + .030 * math.sin(math.pi * min(1, t * 1.15)) * (1 - .55 * t), z) for t in u for z in (-.122, .122)]; f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)[::s] for i in range(6)]; return p, f
G('book', [pages(1), pages(-1)], 'paper', '#f5ecd6', solid=.006)
G('lens', [torus(.098, .015, 0, 32, 8)[:2]], 'thread', '#c1903f'); G('lens', [(put(lathe([(.001, -.27), (.020, -.262), (.024, -.20), (.017, -.13), (.014, -.105)], 12)[0], r=(0, 0, 0)), lathe([(.001, -.27), (.020, -.262), (.024, -.20), (.017, -.13), (.014, -.105)], 12)[1])], 'wood', '#7a4a28')
o = tools[-2]; [setattr(v, 'co', (v.co.x, v.co.z, v.co.y)) for v in o.data.vertices]
G('hammer', [lathe([(.001, -.10), (.018, -.095), (.016, .05), (.015, .16), (.001, .165)], 10)[:2]], 'wood', '#c69358'); v, f, _ = lathe([(.001, -.075), (.046, -.074), (.050, -.06), (.050, .06), (.046, .074), (.001, .075)], 18); G('hammer', [(put(v, (0, .16, 0), (0, 0, math.pi / 2)), f)], 'wood', '#8a5a34')
G('peg', [block(0, .075, 0, .24, .15, .20, .014)], 'wood', '#d2a468'); G('peg', [lathe([(.001, .13), (.014, .13), (.014, .215), (.030, .216), (.030, .232), (.001, .234)], 12)[:2]], 'felt', '#6b6a70')
G('desk', [block(0, .150, 0, .46, .022, .26, .008), block(-.19, .07, 0, .030, .14, .20, .006), block(.19, .07, 0, .030, .14, .20, .006)], 'wood', '#c99560')
G('writer', [block(0, .030, .0, .25, .055, .19, .014), block(0, .075, -.055, .25, .060, .075, .014), (put(lathe([(.001, -.145), (.024, -.143), (.026, 0), (.024, .143), (.001, .145)], 12)[0], (0, .112, -.055), (0, 0, math.pi / 2)), lathe([(.001, -.145), (.024, -.143), (.026, 0), (.024, .143), (.001, .145)], 12)[1])], 'felt', '#3f5f58')
G('writer', [ball(-.084 + .034 * i + .010 * j, .062, .012 + .030 * j, .0135, 8, (1, .6, 1)) for i in range(6) for j in range(3)], 'felt', '#f1e4c8'); a = np.linspace(0, 1, 6); G('writer', [([(x, .125 + .155 * t, -.075 - .045 * t * t) for t in a for x in (-.085, .085)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(5)])], 'paper', '#fbf5e6', solid=.004)
G('box', [block(0, .115, 0, .30, .23, .25, .012)], 'paper', '#c79a62'); G('box', [block(0, .1155, 0, .052, .237, .2555, .003), block(0, .1155, 0, .306, .02, .02, .003)], 'thread', '#b1452f')
v, f = ball(0, .13, 0, .13, 24); G('ball', [(v, f)], 'felt', '#c4402f'); G('ball', [torus(.1315, .010, .13, 36, 6)[:2], (put(torus(.1315, .010, 0, 36, 6)[0], (0, .13, 0), (math.pi / 2, 0, 0)), torus(.1315, .010, 0, 36, 6)[1])], 'boucle', '#f3e6c9')
def cush(X, Y, Z): return (((X / .34) ** 4 + (Z / .25) ** 4) ** .25 - 1) * .16 + np.abs(Y - .045) * 1.7 - .062 * np.clip(1 - .55 * ((X / .34) ** 2 + (Z / .25) ** 2), .1, 1) * 1.4
q = thin(smooth(mesh('c', *field(cush, (-.42, -.05, -.32), (.42, .17, .32), .014, 1.0)), 2), 700); G('cushion', [(np.array([v.co[:] for v in q.data.vertices]), [tuple(p.vertices) for p in q.data.polygons])], 'cotton', '#7d93ab'); bpy.data.objects.remove(q, do_unlink=True)
# ---- pom-poms: yarn tied round the middle, so every end stands out by itself. One for each hand, and a big one of many colours to run after
def yarn(R, n, seed, take, r=.0085, core=.0):
    g = np.random.default_rng(seed); out = []
    for i in range(n):
        if i % take[1] not in take[0]: continue
        y = 1 - 2 * (i + .5) / n; a = i * 2.39996; d = np.array([math.sqrt(1 - y * y) * math.cos(a), y, math.sqrt(1 - y * y) * math.sin(a)]) + g.normal(0, .16, 3); d /= np.linalg.norm(d); side = np.cross(d, g.normal(0, 1, 3)); side /= np.linalg.norm(side) + 1e-6; L = R * (.80 + .26 * g.random()); u = np.linspace(.12, 1, 5)[:, None]
        q = d * u * L + side * (np.sin(u * 3.4) * R * .11 * g.normal(0, .8)) + np.array([0, -1, 0]) * (u ** 2.4) * R * .13; out.append(tube(q, [r * .8, r, r * 1.08, r * 1.12, r * .75], 4))
    return out
G('pom', [*yarn(.150, 210, 3, ((0, 1), 3)), ball(0, 0, 0, .075, 10)], 'cotton', '#ffffff'); G('pom', yarn(.146, 210, 3, ((2,), 3)), 'cotton', '#f6ead2')
for i, c in enumerate(('#c8433a', '#e7b13f', '#6f9a4a', '#3a9d97', '#e79aab')): G('pomball', yarn(.215, 330, 8, ((i,), 5), .0115) + ([ball(0, 0, 0, .12, 10)] if i == 0 else []), 'cotton', c)
# ---- what flies about: small stuffed felt shapes, puffs of cotton, slips of paper
def stuffed(P, H, k=5):
    P = np.asarray(P, float); n = len(P); c = P.mean(0); V, F = [(*c, H)], []
    for j in range(1, k + 1): t = j / k; V += [(*(c + (p - c) * t), H * math.sqrt(max(0, 1 - t ** 3.2))) for p in P]
    m = len(V); V += [(x, y, -z) for x, y, z in V[:1 + (k - 1) * n]]; at = lambda j, i, b: 0 + b * m if j == 0 else (1 + (j - 1) * n + i % n) + (0 if j == k else b * m)
    for b in (0, 1):
        for i in range(n):
            f = [(at(0, 0, b), at(1, i, b), at(1, i + 1, b))] + [(at(j, i, b), at(j + 1, i, b), at(j + 1, i + 1, b), at(j, i + 1, b)) for j in range(1, k)]; F += f if b == 0 else [q[::-1] for q in f]
    return V, F
th = np.linspace(0, T, 33)[:-1]; G('heart', [stuffed([(.0060 * 16 * math.sin(a) ** 3, .0060 * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) + .01) for a in th], .040)], 'felt', '#ffffff')
def star(a): u = (a / T * 5) % 1; k = abs(u - .5) * 2; r = .046 + .060 * k ** 1.25; return (r * math.sin(a), r * math.cos(a))
G('star', [stuffed([star(a) for a in np.linspace(0, T, 41)[:-1]], .030)], 'felt', '#ffffff')
G('puff', [ball(x, y, z, r, 9) for x, y, z, r in ((0, 0, 0, .062), (.052, -.012, .012, .044), (-.050, -.008, .010, .046), (.010, .038, -.010, .046), (-.006, -.010, .046, .040))], 'fleece', '#ffffff')
G('slip', [([(x, .010 * math.sin(3.0 * t), z) for t, z in ((t, -.052 + .104 * t) for t in np.linspace(0, 1, 5)) for x in (-.032, .032)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(4)])], 'paper', '#ffffff', solid=.003)
G('note', [ball(-.034, -.052, 0, .034, 10, (1.15, .85, .7)), block(-.002, .018, 0, .012, .140, .012, .004), (put(block(0, 0, 0, .062, .016, .012, .004)[0], (.026, .072, 0), (0, 0, -.55)), block(0, 0, 0, .062, .016, .012, .004)[1])], 'felt', '#ffffff')
G('zed', [block(0, .056, 0, .120, .028, .030, .009), block(0, -.056, 0, .120, .028, .030, .009), (put(block(0, 0, 0, .150, .028, .029, .009)[0], (0, 0, 0), (0, 0, .82)), block(0, 0, 0, .150, .028, .029, .009)[1])], 'felt', '#ffffff')
# ---- toys: wound yarn, a basket of it, knitting, a felt balloon, and a cardboard box to hide in
def wound(at, R, n, seed, r=.0085, seg=22):
    g = np.random.default_rng(seed); out = [(put(ball(0, 0, 0, R, 14)[0], at), ball(0, 0, 0, R, 14)[1])]
    for i in range(n): a = g.normal(0, 1, 3); v, f = torus(R * (.985 + .03 * g.random()), r, R * .30 * g.uniform(-1, 1), seg, 3)[:2]; v = np.array(v); rad = np.hypot(v[:, 0], v[:, 2]); k = np.sqrt(np.clip(1 - (v[:, 1] / R) ** 2 * .9, .2, 1)); v[:, 0] *= k; v[:, 2] *= k; out.append((put(v, at, (g.uniform(0, T), g.uniform(0, T), g.uniform(0, T))), f))
    return out
G('skein', wound((0, 0, 0), .20, 30, 5), 'cotton', '#ffffff')
weavy = lambda A, I, r, y: (r * (1 + .030 * np.cos(A * 15 + I * math.pi)), y + .012 * np.sin(A * 2 + .6) * (I > 5)); G('basket', [lathe([(.001, .012), (.30, .010), (.345, .030), (.375, .075), (.395, .12), (.410, .165), (.420, .21), (.426, .255), (.430, .30), (.420, .318), (.400, .305), (.392, .25), (.370, .15), (.30, .10), (.001, .10)], 60, weavy)[:2], torus(.428, .024, .312, 60, 8, lambda A, I, r, y: (r + .006 * np.sin(A * 30 + I), y + .012 * np.sin(A * 2 + .6)))[:2]], 'reed', '#c99a58')
for x, y, z, r, c, k in ((-.17, .30, .10, .165, '#c8433a', 1), (.16, .31, .13, .155, '#e7b13f', 2), (.02, .32, -.17, .165, '#3a9d97', 3), (.02, .47, .03, .145, '#e79aab', 4)): G('basket', wound((x, y, z), r, 15, k, .0085, 20), 'cotton', c)
G('knit', [(put(lathe([(.001, -.20), (.009, -.19), (.0085, .15), (.001, .20)], 7)[0], (sx * .06, .0, .0), (.25, 0, sx * .95)), lathe([(.001, -.20), (.009, -.19), (.0085, .15), (.001, .20)], 7)[1]) for sx in (-1, 1)], 'wood', '#d9b27a')
def scarf(n=26): t = np.linspace(0, 1, n); y = -.02 - .30 * np.minimum(1, t * 1.9); z = .02 + .03 * np.sin(t * 9) + .34 * np.maximum(0, t - .5) * 1.4; return [(x, yy + .010 * math.sin(tt * 40) * (abs(x) > .05), zz) for tt, yy, zz in zip(t, y, z) for x in (-.105, -.05, 0, .05, .105)], [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(n - 1) for j in range(4)]
G('knit', [scarf()], 'knit', '#ffffff', solid=.016)
G('balloon', [lathe([(.001, .50), (.020, .500), (.014, .520), (.050, .560), (.120, .640), (.175, .735), (.195, .830), (.180, .920), (.125, .990), (.055, 1.025), (.001, 1.032)], 26)[:2]], 'felt', '#ffffff'); G('balloon', [tube(np.stack([.018 * np.sin(np.linspace(0, 5, 12)), np.linspace(-.02, .51, 12), .012 * np.sin(np.linspace(0, 7, 12))], 1), .0042, 5)], 'thread', '#f3e6c9')
w, d, h, y0 = 1.30, .86, .80, .24; G('hide', [block(0, y0 + h, 0, w, .022, d, .006), block(0, y0 + h / 2, -d / 2, w, h, .022, .006), block(-w / 2, y0 + h / 2, 0, .022, h, d, .006), block(w / 2, y0 + h / 2, 0, .022, h, d, .006), block(0, y0 + .135, d / 2, w, .27, .022, .006), block(0, y0 + h - .135, d / 2, w, .27, .022, .006), block(-w / 2 + .17, y0 + h / 2, d / 2, .34, .30, .021, .004), block(w / 2 - .17, y0 + h / 2, d / 2, .34, .30, .021, .004)], 'paper', '#c79a62'); G('hide', [block(0, y0 + h + .002, 0, .15, .024, d + .004, .003), block(0, y0 + h - .07, d / 2 + .002, .15, .14, .023, .003)], 'thread', '#e9d6a8')
FLY = ('pom', 'pomball', 'heart', 'star', 'puff', 'slip', 'note', 'zed', 'skein', 'basket', 'knit', 'balloon', 'hide')
al = [B, sa, kn, *hats, *tools]; shade([B, sa, kn], rays=48, far=.3); [shade([o for o in hats if o.name.startswith(f'hat{i}_')], rays=32, far=.14) for i in range(10)]; [shade([o for o in tools if o.name.startswith(k + '_')], rays=32, far=.14) for k in ('book', 'lens', 'hammer', 'peg', 'desk', 'writer', 'box', 'ball', 'cushion', *FLY)]
for n in ('body', 'sash', 'knot'): print(n, len(bpy.data.objects[n].data.polygons))
export(OUT, al)
if '--look' in sys.argv:
    import kit; kit.scene(1500, 700, 14, False, power=.6, threads=2); kit.light('AREA', (-3, -4, 5), (2, 0, .4), 420, 3, (1, .94, .86)); kit.camera((2.3, -11.4, 1.9), (2.3, 0, 1.0), 62); rz = []
    def show(objs, x, z=0, y=0, turn=-.25):
        r = bpy.data.objects.new('r', None); bpy.context.collection.objects.link(r); r.rotation_euler = (math.pi / 2, 0, turn); r.location = (x, y, z)
        for o in objs: c = o.copy(); bpy.context.collection.objects.link(c); c.parent = r
    for m in bpy.data.materials:
        if '#' in m.name: m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*kit.lin(m.name.split('#')[1][:6]), 1); p.inputs['Roughness'].default_value = 1
    for o, c in ((B, 'dd6438'), (sa, '5a3a24'), (kn, '5a3a24')): o.data.materials.append(kit.mat(c, 1, coat=0))
    for i in range(10): x, y = (i % 5) * 1.15, (i // 5) * -1.3; show([B, sa, kn], x, 0, y, 2.6 if i == 4 else -.25); show([o for o in hats if o.name.startswith(f'hat{i}_')], x, .855, y)
    for i, k in enumerate(('book', 'lens', 'hammer', 'peg', 'desk', 'writer', 'box', 'ball', 'cushion')): show([o for o in tools if o.name.startswith(k + '_')], -.4 + i * .68, .3 if k in ('lens', 'hammer') else 0, -2.3)
    for i, k in enumerate(FLY): show([o for o in tools if o.name.startswith(k + '_')], -.2 + (i % 7) * .85, 2.35 - (i // 7) * 1.35, 0, -.2)
    for o in al: o.hide_render = True
    kit.shot(sys.argv[-1])
