# (run inside build_market.py) who sells what, and where everything stands
PH = lambda n: os.path.join(SRC, 'models', n, n + '.gltf'); OWN = lambda n: os.path.join(ROOT, 'public', 'assets', 'models', n + '.glb')
source('apple', PH('food_apple_01'), None, size=.085, tris=420); source('sweetpotato', PH('sweet_potato'), None, size=.19, tris=420); source('pomegranate', PH('food_pomegranate_01'), None, size=.10, tris=420); source('lychee', PH('food_lychee_01'), None, size=.04, tris=160)
source('lemon', OWN('lemon'), ['Lemon_Whole'], size=.092, tris=420); source('blueberry', OWN('tart'), ['Blueberry_Mesh'], size=.017, tris=110); source('cherry', OWN('puff'), ['Cherry_Mesh'], size=.058, tris=260); source('mango', OWN('fruit'), ['Mangos_Whole'], size=.135, tris=600); source('muscat', OWN('fruit'), ['Muscat_Mesh'], size=.027, tris=130); source('strawberry', OWN('tart'), ['Strawberry_Mesh'], size=.040, tris=340)
source('crate2', PH('wooden_crate_02'), None, size=.62, tris=900); source('bucket2', PH('wooden_bucket_02'), None, size=.36, tris=1100); source('wicker', PH('wicker_basket_01'), None, size=.44, tris=2600); source('broom', PH('wooden_broom'), None, size=1.32, tris=1500); source('ladder', PH('wooden_ladder'), None, size=2.5, tris=900)

street()
# ---- the fronts, left then right, down to the gate
house(-1, 1.15, 4.65); house(-1, 4.80, 7.10, 2.36, 1.62, False, 'board', 'clay', .74); house(-1, 7.25, 10.75, 2.50, 1.80); house(-1, 10.90, 13.60, 2.38, 1.70, False, 'lattice', 'clay', .80)
house(1, .70, 2.95, 2.36, 1.60, False, 'board', 'clay', .74); house(1, 3.10, 6.90, 2.48, 1.85, True, 'lattice', 'plaster'); house(1, 7.05, 9.45, 2.40, 1.62, False, 'lattice', 'plaster', .80); house(1, 9.60, 12.30, 2.44, 1.75, False, 'board', 'clay', .80)
for s, y0, y1 in ((-1, -.6, 1.05), (1, -.6, .60), (-1, 13.7, 17.5), (1, 12.4, 17.5)):                    # clay walls with a tile cap in the gaps
    quadsheet('wall', lambda u, v: V((s * 2.16, y0 + (y1 - y0) * u, 2.05 * v)), 16, 8, 'clay', (1.0, .92, .82), ((y1 - y0) / 1.6, 1.3)); roof(y0, y1, s * 2.22, s * 1.86, 2.32, 2.12, ends=False); beam((s * 2.13, y0, .16), (s * 2.13, y1, .16), .05, .32, 'plank', foot=0)

# ---------------------------------------------------------------- 1. Usu the rabbit: flour, sugar, beans   (left, y 1.15..4.65)
T = counter(-1, 1.55, 4.25)
def tray(s, T, name, t, u, r=.15, **k):
    p = T(t, u); since = len(ALL); e = sell(name, p) if name else None; mw, h = basket(p, r, s=-s * 1 if False else -s, **k); return e, since, mw, h
for nm, u, col, size, asp, tg in (('azuki', .30, (.30, .055, .045), .0052, (1, .74, .74), '小豆'), ('shiroan', .52, (.93, .84, .66), .0068, (1, .70, .62), '白豆'), ('almonds', .74, (.60, .36, .19), .0105, (1, .62, .36), '木の実')):
    e, n0, mw, h = tray(-1, T, nm, .40, u, .185); beans(mw, .155, .030, .036, col, size, 1300 if size < .006 else 1250 if size < .009 else 560, asp=asp); adopt(e, n0); tag(T(.80, u + .06) + V((0, 0, .01)), tg, '', -1)
for u, col in ((.10, (.10, .085, .075)), (.92, (.80, .70, .42))): mw, h = basket(T(.42, u), .14, s=1); beans(mw, .118, .026, .030, col, .0032 if u < .5 else .0040, 900, asp=(1, .6, .4) if u < .5 else (1, 1, 1))
sack((-1.88, 4.46, 0), .20, .40, (.95, .92, .86), 'flour'); sack((-2.06, 1.30, 0), .18, .36, (.90, .74, .50), 'sugar'); sack((-2.75, 1.62, .42), .21, .44, (.96, .93, .88), 'rice'); sack((-3.15, 1.55, .42), .19, .38, (.95, .92, .86), 'flour2'); sack((-2.80, 4.22, .42), .20, .42, (.86, .80, .68), 'wheat')
# the mortar and the mallet
lathe_ = lathe('usu', [(0, 0), (.235, 0), (.25, .03), (.20, .16), (.205, .22), (.30, .34), (.315, .50), (.30, .52), (.25, .515), (.20, .42), (.10, .36), (0, .35)], (-3.45, 3.55, .42), M['old'], 40, smooth=40); paint(lathe_, (1.1, .95, .8)); quadsheet('mochi', lambda u, v: V((-3.45 + math.cos(u * 6.283) * .20 * v, 3.55 + math.sin(u * 6.283) * .20 * v, .42 + .40 + .07 * (1 - v * v) + .008 * math.sin(u * 19))), 28, 8, 'food', (.97, .95, .90))
beam((-3.62, 3.30, .98), (-3.18, 3.72, 1.10), .035, .035, 'raw', (1.1, .95, .8)); o = cyl('kine', .058, .36, (0, 0, -.18), M['raw'], 20, bevel=.01); o.matrix_world = Matrix.Translation((-3.62, 3.30, .98)) @ Matrix.Rotation(.25, 4, 'X'); box_uv(o, .8); paint(o, (1.1, .95, .8))
for z, items in ((1.22, 6), (1.58, 6)):                                       # shelves of tubs and folded paper bags
    beam((-3.80, 1.45, z), (-3.80, 4.35, z), .24, .03, 'raw', (.95, .85, .72))
    for i in range(items):
        y = 1.70 + i * .47 + R.random() * .06
        if (i + (z > 1.4)) % 3 == 0: jar((-3.80, y, z + .015), [(0, 0), (.075, 0), (.098, .05), (.10, .13), (.075, .19), (.060, .205), (.066, .215), (.05, .215), (0, .20)], R.choice(((.34, .22, .14), (.62, .55, .44), (.20, .24, .26))))
        elif (i + (z > 1.4)) % 3 == 1: bucket((-3.80, y, z + .015), .085, .17)
        else:
            o = box('bag', (.13, .17, .22), (-3.865, y - .085, z + .015), M['linen'], bevel=.012); box_uv(o, .6); paint(o, R.choice(((.86, .76, .58), (.92, .88, .78))), .06); craft.jitter(o, .008, .07, i); 
noren('flour', -1.44, 1.62, 4.18, 2.20, .46, 1, 'noren_flour'); sign(-1, 1.02, 2.62, '粉'); lantern((-1.38, 1.30, 2.10), .135, .36, '粉', 1); lantern((-1.38, 4.50, 2.10), .135, .36, '屋', 1); lantern((-2.62, 2.2, 2.26), .13, .32); lantern((-2.62, 3.7, 2.26), .13, .32)

# ---------------------------------------------------------------- 2. Kuma-san the bear: eggs, milk, butter, honey   (right, y 3.10..6.90)
T = counter(1, 3.55, 6.45, z=.68)
for i in range(4):                                                          # eggs bound in straw, five to a bundle, as they were carried
    p = T(.42, .08 + i * .085); L = .34
    for k in range(5): o = lathe('egg', [(0, 0), (.010, .001), (.0185, .010), (.0215, .023), (.0190, .038), (.010, .0525), (0, .056)], p + V((-.13 + k * .062, 0, .012)), M['food'], 18); paint(o, R.choice(((.96, .86, .72), (.93, .78, .62), (.97, .93, .85))), .03)
    for k in range(15): a = -1.9 + 3.8 * k / 14; q = lambda t: p + V((-.21 + .42 * t, math.sin(a) * .031 * (math.sin(math.pi * min(1, max(0, .10 + .8 * t))) ** .5), .030 - math.cos(a) * .030 * (math.sin(math.pi * min(1, max(0, .10 + .8 * t))) ** .5))); paint(tube('straw', [q(t / 5) for t in range(6)], .0030, M['rope'], bevel_res=1, res=3), (1.35, 1.2, .95)) if abs(a) < 1.35 or k % 3 == 0 else None
    for k in range(6): xx = p.x - .165 + k * .064; paint(tube('tie', [(xx, p.y + math.cos(b / 10 * 6.283) * .031, p.z + .034 + math.sin(b / 10 * 6.283) * .031) for b in range(10)], .0026, M['rope'], cyclic=True, bevel_res=1, res=2), (1.3, 1.15, .9))
HON = [(0, 0), (.050, 0), (.063, .010), (.067, .035), (.067, .060), (.064, .080), (.056, .098), (.046, .108), (.050, .114), (.050, .124), (.040, .124), (.038, .110), (0, .106)]
n0 = len(ALL); e = sell('honey', T(.40, .56))
for a, b, l in ((-.10, -.10, 0), (-.10, .06, 0), (.07, -.10, 0), (.07, .06, 0), (-.015, -.02, .125)):
    p = T(.40, .56) + V((a, b, .012 + l + a * .26)); o = jar(p, HON, (.90, .82, .66), drip=(.74, .38, .07)); c = lathe('cap', [(0, .004), (.046, .003), (.053, -.006), (.054, -.012), (.070, -.024), (.069, -.027), (.052, -.013), (0, .001)], p + V((0, 0, .126)), M['linen'], 24, smooth=70); paint(c, (.98, .93, .80)); cv = c.data.vertices; [setattr(w, 'co', w.co + V((0, 0, .004 * math.sin(math.atan2(w.co.y, w.co.x) * 9)))) for w in cv if math.hypot(w.co.x, w.co.y) > .06]; paint(tube('tie', [(p.x + math.cos(k / 12 * 6.283) * .056, p.y + math.sin(k / 12 * 6.283) * .056, p.z + .114) for k in range(12)], .0028, M['rope'], cyclic=True, bevel_res=1, res=2), (1.2, .5, .3))
adopt(e, n0); tag(T(.86, .66), 'はち蜜', '', 1)
n0 = len(ALL); e = sell('cream', T(.42, .74))
for dy, k in ((-.09, 1), (.09, .86)):
    p = T(.42, .74) + V((0, dy, .01)); jar(p, [(0, 0), (.060 * k, 0), (.082 * k, .04), (.086 * k, .11), (.060 * k, .19), (.040 * k, .215), (.040 * k, .245), (.050 * k, .258), (.044 * k, .262), (.034 * k, .25), (.034 * k, .23), (0, .225)], (.95, .92, .85)); c = lathe('cap', [(0, .020), (.030 * k, .018), (.056 * k, .002), (.058 * k, -.022), (.054 * k, -.022), (.048 * k, 0), (0, .012)], p + V((0, 0, .262)), M['linen'], 24, smooth=70); paint(c, (.30, .40, .56))
adopt(e, n0); tag(T(.86, .80), '牛乳', '', 1)
for i in range(3):                                                          # butter in paper, tied
    p = T(.40, .90) + V((-.02 * i, -.05 * (i % 2), .012 + .058 * i)); o = box('butter', (.15, .10, .055), (p.x - .075, p.y - .05, p.z), M['linen'], bevel=.010); box_uv(o, .5); paint(o, (.98, .92, .72)); 
    beam((p.x, p.y - .052, p.z + .057), (p.x, p.y + .052, p.z + .057), .005, .003, 'rope', (1, .5, .35)); beam((p.x - .077, p.y, p.z + .057), (p.x + .077, p.y, p.z + .057), .005, .003, 'rope', (1, .5, .35), up=(0, 0, 1))
for z in (1.20, 1.60):
    beam((3.80, 3.40, z), (3.80, 6.60, z), .26, .03, 'raw', (.95, .85, .72))
    for i in range(8):
        y = 3.62 + i * .40 + R.random() * .05; k = .9 + R.random() * .4
        jar((3.80, y, z + .015), [(0, 0), (.055 * k, 0), (.078 * k, .03 * k), (.082 * k, .12 * k), (.060 * k, .18 * k), (.036 * k, .20 * k), (.040 * k, .225 * k), (.03 * k, .225 * k), (0, .21 * k)], *R.choice((((.86, .78, .62), 'glaze', 32, (.66, .34, .07)), ((.92, .88, .80), 'glaze', 32, (.34, .42, .44)), ((.42, .27, .17), 'glaze', 32, (.80, .66, .42)), ((.93, .90, .84),))))
bucket((2.62, 3.55, .42), .20, .30, fill=(.97, .95, .90)); bucket((2.72, 6.30, .42), .18, .28, fill=(.97, .95, .90)); crate((1.92, 6.72, 0), .50, .36, .26, 1.57); barrel((3.30, 6.45, .42)); barrel((3.32, 3.50, .42), .21, .46); put('wicker', Matrix.Translation((1.96, 3.26, .17)))
noren('eggs', 1.46, 3.62, 6.38, 2.26, .46, -1, 'noren_eggs'); sign(1, 2.98, 2.66, '卵'); lantern((1.40, 3.28, 2.16), .135, .36, '卵', -1); lantern((1.40, 6.72, 2.16), .135, .36, '蜜', -1); lantern((2.62, 4.25, 2.32), .13, .32); lantern((2.62, 5.75, 2.32), .13, .32)

# ---------------------------------------------------------------- 3. Saru the monkey: fruit   (left, y 7.25..10.75)
T = counter(-1, 7.60, 10.40, z=.62, lean=.24)
for nm, key, u, t, r, n, k, tg, lay in (('mango', ['mango'], .085, .56, .19, 8, 1, '芒果', 2), ('strawberries', ['strawberry'], .260, .56, .165, 40, 1, '苺', 3), ('lemon', ['lemon'], .430, .56, .165, 15, 1, '檸檬', 3), ('muscat', ['muscat'], .600, .56, .160, 95, 1, '葡萄', 4), ('cherries', ['cherry'], .760, .56, .150, 42, 1, '桜桃', 3), ('blueberries', ['blueberry'], .905, .56, .125, 150, 1, '青苺', 4)):
    e, n0, mw, h = tray(-1, T, nm, t, u, r); heap(key, mw, r * .96, .012, n, layers=lay, k=k); adopt(e, n0); tag(T(.98, u + .05) + V((0, 0, .02)), tg, '', -1)
mw = crate((-1.62, 7.42, 0), .52, .38, .26, 1.57); heap(['apple'], mw, .20, .05, 22, layers=3); mw = crate((-1.60, 10.66, 0), .52, .38, .26, 1.60); heap(['sweetpotato'], mw, .18, .06, 12, layers=3, upright=.2); mw = crate((-2.75, 7.70, .42), .50, .36, .26, .2); heap(['pomegranate'], mw, .18, .05, 14, layers=2)
mw = crate((-2.80, 10.30, .42), .50, .36, .26, -.2); heap(['apple'], mw, .18, .05, 16, layers=2); put('bucket2', Matrix.Translation((-3.35, 10.2, .60)))
for i in range(5):                                                          # persimmons drying under the eave, on strings
    y = 7.75 + i * .62; x = -1.62
    for k in range(5): z = 2.12 - k * .085; o = lathe('kaki', [(0, -.026), (.020, -.024), (.031, -.006), (.029, .012), (.015, .022), (0, .020)], (x + (R.random() - .5) * .012, y + (R.random() - .5) * .012, z), M['food'], 14); paint(o, (.80, .30, .07), .16); paint(cyl('calyx', .014, .006, (x, y, z + .019), M['food'], 8), (.25, .20, .10))
    paint(tube('string', [(x, y, 2.30), (x, y, 1.76)], .0022, M['rope'], bevel_res=1))
for z in (1.18, 1.56):
    beam((-3.80, 7.55, z), (-3.80, 10.45, z), .28, .03, 'raw', (.95, .85, .72))
    for i in range(5):
        y = 7.85 + i * .56; mw, h = basket((-3.80, y, z + .017), .125, s=1, tilt=.30); heap([['apple'], ['lemon'], ['pomegranate'], ['lychee'], ['mango']][(i + int(z > 1.3) * 2) % 5], mw, .11, .012, 9 if i != 3 else 24, layers=2)
noren('fruit', -1.46, 7.66, 10.34, 2.28, .42, 1, 'noren_fruit'); sign(-1, 7.12, 2.70, '果'); lantern((-1.38, 7.40, 2.18), .135, .36, '果', 1); lantern((-1.38, 10.60, 2.18), .135, .36, '実', 1); lantern((-2.62, 8.25, 2.34), .13, .32); lantern((-2.62, 9.75, 2.34), .13, .32)

# ---------------------------------------------------------------- the shut ones, and what stands about
sign(1, 7.0, 2.50, '茶'); lantern((1.62, 7.30, 2.02), .11, .28, '茶', -1); sign(1, 9.5, 2.54, '器'); sign(-1, 10.85, 2.52, '洋'); sign(-1, 4.74, 2.48, '香')
lantern((1.62, 12.0, 2.06), .11, .28, '器', -1); lantern((-1.62, 13.3, 2.02), .11, .28, '洋', 1)
barrel((-1.96, 5.20, 0)); barrel((-1.94, 5.74, 0)); barrel((-1.95, 5.46, .52), .23, .50); crate((-1.90, 6.62, 0), .46, .34, .24, .1); crate((-1.93, 6.64, .245), .44, .32, .22, -.12); put('ladder', Matrix.Translation((2.00, 8.75, 1.22)) @ Matrix.Rotation(-.16, 4, 'Y') @ Matrix.Rotation(1.57, 4, 'Z')); put('broom', Matrix.Translation((2.02, 2.72, .66)) @ Matrix.Rotation(-.12, 4, 'Y')); put('crate2', Matrix.Translation((1.86, 11.2, .22)) @ Matrix.Rotation(.2, 4, 'Z')); put('bucket2', Matrix.Translation((1.90, 1.35, .17))); put('wicker', Matrix.Translation((1.88, 7.75, .17)))
for i in range(3): bucket((1.90 + (i % 2) * .02, 10.0 + i * .36, 0), .15, .23, fill=(.05, .07, .08) if i != 1 else None)
# an umbrella left open to dry
ux, uy, uz = -1.62, 12.3, .58; n = 32; Rm = Matrix.Translation((ux, uy, uz)) @ Matrix.Rotation(1.12, 4, 'Y') @ Matrix.Rotation(.3, 4, 'Z')
o = quadsheet('wagasa', lambda u, v: Rm @ V((math.cos(u * 6.2832) * .60 * v, math.sin(u * 6.2832) * .60 * v, .20 * (1 - v) - .012 * (1 - abs(math.sin(u * 6.2832 * n / 2))) * v)), n * 4, 6, 'linen', (.62, .13, .09), (6, 1), .002)
for i in range(n): a = i / n * math.tau; beam(Rm @ V((0, 0, .195)), Rm @ V((math.cos(a) * .605, math.sin(a) * .605, -.014)), .004, .005, 'bamboo', bev=.001)
beam(Rm @ V((0, 0, .25)), Rm @ V((0, 0, -.55)), .016, .016, 'bamboo', (.8, .7, .6))
# strings of paper lamps across the street
for y0, n in ((3.0, 4), (6.95, 4), (10.8, 4)):
    pts = [(-1.6 + 3.2 * i / 12, y0 + .25 * math.sin(i / 12 * 3.14), 2.98 - .26 * math.sin(math.pi * i / 12)) for i in range(13)]; paint(tube('line', pts, .004, M['rope'], bevel_res=1))
    for i in range(n): t = (i + .5) / n * 12; k = int(t); f = t - k; p = V(pts[k]).lerp(V(pts[k + 1]), f); lantern((p.x, p.y, p.z - .09), .085, .20)

# ---------------------------------------------------------------- the gate at the end, and the town behind it
G = 16.2
for x in (-1.25, 1.25): beam((x, G, 0), (x, G, 2.95), .24, .24, 'beam', bev=.02, foot=0)
beam((-1.65, G, 2.72), (1.65, G, 2.72), .20, .28, 'beam', bev=.02, up=(0, 0, 1)); beam((-1.45, G, 2.30), (1.45, G, 2.30), .12, .16, 'beam')
for sx in (-1, 1):
    a, b = (.03, 1.12) if sx > 0 else (-1.12, -.03)
    for x in (a + .05, b - .05): beam((x, G, .08), (x, G, 2.20), .09, .07, 'beam', foot=0)
    for z in (.14, .95, 1.10, 2.14): beam((a, G, z), (b, G, z), .06, .10, 'beam', foot=0)
    n = 9
    for i in range(n): x = a + .10 + (b - a - .20) * i / (n - 1); beam((x, G, 1.1), (x, G, 2.14), .035, .03, 'beam')
    for i in range(6): x = a + (b - a) * (i + .5) / 6; beam((x, G + .01, .16), (x, G + .01, .93), (b - a) / 6 - .004, .022, 'plank', (.9, .8, .7), up=(0, 1, 0), foot=0)
def roofx(x0, x1, y_, z_, dy, dz):
    s0 = len(ALL); roof(x0, x1, 0, dy, dz, 0); mw = Matrix.Translation((0, y_, z_)) @ Matrix(((0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    for o in ALL[s0:]: o.matrix_world = mw @ o.matrix_world
roofx(-1.95, 1.95, G, 2.95, -.72, .52); roofx(-1.95, 1.95, G, 2.95, .72, .52); beam((-2.0, G, 3.52), (2.0, G, 3.52), .16, .15, 'tile', (.7, .72, .78)); lantern((0, G - .30, 2.62), .17, .44, '門'); 
def far(x, y, w, d, z, h, lit):                                             # houses further up the hill: walls, a hipped roof, some lit windows
    o = box('far', (w, d, h), (x - w / 2, y - d / 2, z), M['clay'], bevel=0); box_uv(o, 1.6); paint(o, (.8, .76, .74), .2); roofx(x - w / 2 - .3, x + w / 2 + .3, y, z + h, -d / 2 - .45, .95); roofx(x - w / 2 - .3, x + w / 2 + .3, y, z + h, d / 2 + .45, .95)
    for i in range(lit): q = quadsheet('Shoji', lambda u, v: V((x - w / 2 + .3 + (w - .6) * (i + .15 + .7 * u) / lit, y - d / 2 - .02, z + h * .35 + h * .4 * v)), 1, 1, 'shoji'); [beam((x - w / 2 + .3 + (w - .6) * (i + .15 + .7 * k / 4) / lit, y - d / 2 - .035, z + h * .35), (x - w / 2 + .3 + (w - .6) * (i + .15 + .7 * k / 4) / lit, y - d / 2 - .035, z + h * .75), .03, .03, 'beam') for k in range(5)]
far(-3.4, 21, 4.4, 3, .3, 3.0, 2); far(2.6, 22.5, 4.0, 3, 1.0, 3.1, 2); far(-.6, 27, 4.6, 3, 2.4, 2.8, 3); far(6.5, 27, 4.4, 3, 2.2, 2.8, 2); far(-6.8, 27.5, 4.6, 3, 2.0, 3.0, 2); far(3.4, 33, 5, 3, 4.2, 2.8, 2); far(-4.2, 34, 5, 3, 4.6, 2.8, 2)
for x, y in ((0.95, 24.6), (2.05, 24.6), (.95, 25.7), (2.05, 25.7)): beam((x + (1.5 - x) * 0, y, 2.0), (1.5 + (x - 1.5) * .72, 25.15 + (y - 25.15) * .72, 8.3), .13, .13, 'beam')   # the fire tower
for z in (4.2, 6.0, 7.6): k = 1 - (z - 2) / 6.3 * .28; [beam((1.5 + a * .55 * k, 25.15 + b * .55 * k, z), (1.5 + c_ * .55 * k, 25.15 + d_ * .55 * k, z), .08, .10, 'beam') for a, b, c_, d_ in ((-1, -1, 1, -1), (-1, 1, 1, 1), (-1, -1, -1, 1), (1, -1, 1, 1))]
o = box('deck', (1.3, 1.3, .08), (.85, 24.5, 7.62), M['old']); box_uv(o, 1.6); paint(o); roofx(.65, 2.35, 25.15, 8.35, -.95, .55); roofx(.65, 2.35, 25.15, 8.35, .95, .55); lantern((1.5, 24.5, 8.28), .16, .38)

# ---------------------------------------------------------------- behind you: the cupboard it all came out of
quadsheet('south', lambda u, v: V((-2.2 + 4.4 * u, -.02 + .004 * noise.noise(V((u * 9, v * 9, 1))), 3.3 * v)), 40, 30, 'clay', (.95, .87, .78), (4.4 / 1.6, 3.3 / 1.6))
for x in (-.50, .50): beam((x, .03, 0), (x, .03, 2.05), .10, .10, 'beam', foot=0)
beam((-.70, .03, 2.05), (.70, .03, 2.05), .12, .14, 'beam'); o = box('Door_Glow', (.90, .01, 1.95), (-.45, .0, .02), M['shoji'], bevel=0); ALL.append(o)
roofx(-1.1, 1.1, .0, 2.22, .55, .24)
for x in (-2.12, -1.1, 1.1, 2.12): beam((x, .02, 0), (x, .02, 3.3), .11, .08, 'beam', foot=0)
beam((-2.2, .02, 3.28), (2.2, .02, 3.28), .12, .18, 'beam')
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'market_out.py')).read())
