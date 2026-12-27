# (run inside build_market.py, "walls") what hangs behind the three who are open: a wall of honeycomb, the moon with its rabbit's mochi, a jungle that bears fruit
from math import sin, cos, pi, tau, sqrt, exp, atan2, hypot
nz = lambda a, b=0.0, c=0.0: noise.noise(V((a, b, c)))
def sm(x, a, b): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
mix3 = lambda a, b, t: tuple(p + (q - p) * t for p, q in zip(a, b))
def glow(m, col, k): b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = k; return m
M['wax'] = vm('Mk_Wax', (1, 1, 1), .55); M['honey'] = glow(vm('Mk_Honey', (1, 1, 1), .12), (1.0, .40, .06), .55); M['moon'] = glow(vm('Mk_Moon', (1, 1, 1), .9), (1.0, .86, .62), 1.15); M['gold'] = vm('Mk_Gold', (1, .74, .36), .4); M['silk'] = vm('Mk_Silk', (1, 1, 1), .8); M['leaf'] = vm('Mk_Leaf', (1, 1, 1), .5)
# the lamps already hanging there (their paper is in the street's own file), and a box round each shop so the light stays in
LAMPS.extend([(-1.38, 1.30, 1.92, .135), (-1.38, 4.50, 1.92, .135), (-2.62, 2.2, 2.10, .13), (-2.62, 3.7, 2.10, .13), (1.40, 3.28, 1.98, .135), (1.40, 6.72, 1.98, .135), (2.62, 4.25, 2.16, .13), (2.62, 5.75, 2.16, .13), (-1.38, 7.40, 2.0, .135), (-1.38, 10.60, 2.0, .135), (-2.62, 8.25, 2.18, .13), (-2.62, 9.75, 2.18, .13)])
for s, y0, y1, zt in ((-1, 1.17, 4.63, 2.42), (1, 3.12, 6.88, 2.48), (-1, 7.27, 10.73, 2.50)):
    for q in ([(s * 2.2, y0, .42), (s * 3.96, y0, .42), (s * 3.96, y0, zt), (s * 2.2, y0, zt)], [(s * 2.2, y1, .42), (s * 3.96, y1, .42), (s * 3.96, y1, zt), (s * 2.2, y1, zt)], [(s * 3.96, y0, .42), (s * 3.96, y1, .42), (s * 3.96, y1, zt), (s * 3.96, y0, zt)], [(s * 2.2, y0, zt), (s * 3.96, y0, zt), (s * 3.96, y1, zt), (s * 2.2, y1, zt)], [(s * 2.2, y0, .42), (s * 3.96, y0, .42), (s * 3.96, y1, .42), (s * 2.2, y1, .42)]):
        me = bpy.data.meshes.new('Shell'); me.from_pydata(q, [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('Shell', me); link(o); o['shell'] = 1; me.materials.append(M['clay'])


class Soup:
    """points, faces, a colour to each point"""
    def __init__(s): s.v, s.f, s.c, s.u = [], [], [], []
    def add(s, vs, fs, cs, us=None): b = len(s.v); s.v += [tuple(v) for v in vs]; s.f += [tuple(i + b for i in f) for f in fs]; s.c += cs if isinstance(cs, list) else [cs] * len(vs); s.u += us or [(0, 0)] * len(vs)
    def make(s, name, m, smooth=True):
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); o = bpy.data.objects.new(name, me); link(o); me.materials.append(M[m]); ul = me.uv_layers.new(name='UVMap'); ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
        for l in me.loops: c = s.c[l.vertex_index]; ul.data[l.index].uv = s.u[l.vertex_index]; ca.data[l.index].color_srgb = (*[min(1, max(0, x)) for x in c], 1)
        me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if not getattr(s, 'keep', 0) else None; bm.to_mesh(me); bm.free(); ALL.append(o); return o


# ================================================================ Kuma: they built it behind the shelves, and then instead of the shelves
wax, hon, DRIPS = Soup(), Soup(), []; wax.keep = hon.keep = 1
CR = .050; DX, DZ = CR * sqrt(3), CR * 1.5; RING = [(cos(pi / 6 + k * pi / 6 - pi / 6) * (1 if k % 2 else cos(pi / 6)), sin(pi / 6 + k * pi / 6 - pi / 6) * (1 if k % 2 else cos(pi / 6))) for k in range(12)]      # corners stand up and down, every second point is the middle of a side
def comb(plane, flip, field, depth, u0, u1, v0, v1, seed, old=.5):
    """natural comb: cells wherever field > 0, their mouths `depth` out from the plane. Some full, some sealed, some empty yet"""
    cells = {}
    for r in range(int((v1 - v0) / DZ) + 1):
        for q in range(int((u1 - u0) / DX) + 1):
            u, w = u0 + (q + .5 * (r % 2)) * DX, v0 + r * DZ
            if field(u, w) > 0: cells[(q, r)] = (u, w)
    wob = lambda u, w: (u + .011 * nz(u * 7, w * 7, seed), w + .011 * nz(u * 7, w * 7, seed + 5)); P = lambda u, w, h: plane(*wob(u, w), h); fc = (lambda *a: a) if not flip else (lambda *a: a[::-1]); hs = []
    for (q, r), (u, w) in cells.items():
        k = nz(u * 2.6, w * 2.6, seed + 9) + (R.random() - .5) * .22; kind = 'cap' if k > .20 else 'honey' if k > -.24 else 'empty'; e = field(u, w); age = min(1, max(0, .45 + .9 * nz(u * 1.7, w * 1.7, seed + 3) + old * (1 - sm(e, 0, .35)) - .25)); t = .92 + R.random() * .16
        W1 = tuple(c * t for c in mix3((.95, .66, .20), (.60, .33, .10), age)); W2 = tuple(c * t for c in mix3((.80, .44, .09), (.36, .17, .04), age)); W3 = tuple(c * t for c in mix3((.46, .19, .03), (.17, .07, .02), age))
        def ring(k, h, rnd, col, j=0): return [P(u + CR * k * (a * (1 - rnd) + rnd * .93 * cos(i * pi / 6)), w + CR * k * (b * (1 - rnd) + rnd * .93 * sin(i * pi / 6)), depth(u + CR * a * k, w + CR * b * k) + h) for i, (a, b) in enumerate(RING)], [col] * 12
        if kind == 'cap': L = [ring(1, 0, 0, W1), ring(.90, -.0030, .2, W2), ring(.80, .0005, .4, mix3(W1, (.90, .62, .26), .5)), ring(.45, .0062, 1, mix3((.93, .66, .28), (.62, .38, .15), age))]; mid, mc = .0080, mix3((.95, .72, .34), (.62, .38, .16), age)
        else: D = .016 if kind == 'honey' else .046; L = [ring(1, 0, 0, W1), ring(.90, -.0012, .2, W1), ring(.82, -.0080, .5, W2), ring(.74, -D, .9, W3)]; mid, mc = -D - (.006 if kind == 'empty' else 0), tuple(c * .6 for c in W3)
        vs, cs = [], []; [(vs.extend(a), cs.extend(b)) for a, b in L]; vs.append(P(u, w, depth(u, w) + mid)); cs.append(mc); f = []
        for j in range(3):
            for i in range(12): n = (i + 1) % 12; f.append(fc(j * 12 + i, j * 12 + n, (j + 1) * 12 + n, (j + 1) * 12 + i))
        for i in range(12): f.append(fc(36 + i, 36 + (i + 1) % 12, 48))
        wax.add(vs, f, cs)
        for i in range(6):                                                   # at the edge of the comb its side is closed down to the wall
            a = i * pi / 3
            if field(u + cos(a) * DX, w + sin(a) * DX) > 0: continue
            ks = [(i * 2 - 1) % 12, i * 2, (i * 2 + 1) % 12]; top = [L[0][0][k] for k in ks]; low = [P(u + CR * RING[k][0] * 1.0, w + CR * RING[k][1] * 1.0, max(0, depth(u + CR * RING[k][0], w + CR * RING[k][1]) - .075)) for k in ks]; mdl = [P(u + CR * RING[k][0] * 1.10, w + CR * RING[k][1] * 1.10, depth(u, w) - .030) for k in ks]; wax.add(top + mdl + low, [fc(1, 0, 3, 4), fc(2, 1, 4, 5), fc(4, 3, 6, 7), fc(5, 4, 7, 8)], [W1] * 3 + [W2] * 3 + [W3] * 3)
        if kind == 'honey':
            c = tuple(x * (.86 + R.random() * .28) for x in ((.98, .60, .10) if R.random() < .7 else (.88, .40, .04))); hv = [ring(k, h, .6, c)[0] for k, h in ((.80, -.0100), (.62, -.0072), (.32, -.0052))]; hon.add(sum(hv, []) + [P(u, w, depth(u, w) - .0046)], [fc(j * 12 + i, j * 12 + (i + 1) % 12, (j + 1) * 12 + (i + 1) % 12, (j + 1) * 12 + i) for j in range(2) for i in range(12)] + [fc(24 + i, 24 + (i + 1) % 12, 36) for i in range(12)], c); hs.append((u, w, e))
    return hs
def drip(top, L, r, out, fall=None, bulb=1.7, flat=0.0):
    """honey on its way down: thin at first, a fat bead at the end. out(z): where the surface is at that height"""
    n = max(9, int(L / .022)) + 11; m = 12; cut = max(.2, 1 - r * 5.2 / L); vs, fs, cs = [], [], []; x, y, z = top; sd = R.random() * 50
    for i in range(n + 1):
        t = cut * i / (n - 11) if i <= n - 11 else cut + (1 - cut) * sin((i - n + 11) / 11 * pi / 2); zz = z - L * t; q = r * (.55 + .45 * sm(t, 0, .10)) * (1 - .30 * sm(t, .15, .7) + (bulb - .7) * exp(-((t * L - L + r * 1.7) / (r * 1.7)) ** 2)) * sqrt(max(.004, 1 - max(0, (t - 1 + r * 1.7 / L) / (r * 1.7 / L)) ** 2)); cx = out(zz); yy = y + .010 * nz(zz * 5, sd) * sm(t, 0, .3)
        for k in range(m): a = k / m * tau; vs.append((cx + cos(a) * q * (1 - flat), yy + sin(a) * q, zz)); cs.append(mix3((.93, .47, .06), (1.0, .68, .16), t))
    for i in range(n):
        for k in range(m): fs.append((i * m + k, (i + 1) * m + k, (i + 1) * m + (k + 1) % m, i * m + (k + 1) % m))
    fs.append(tuple(range(n * m, n * m + m))[::-1]); hon.add(vs, fs, cs)
    if fall is not None: DRIPS.append((out(z - L), y, z - L, fall))
LOBES = [(3.42, .36, 1.17), (3.96, .33, .98), (4.52, .38, 1.24), (5.12, .36, 1.05), (5.72, .33, 1.18), (6.10, .30, .96), (6.60, .32, 1.20)]
def cf(u, w): return min(max((w - b) - .62 * ((u - c) / hw) ** 2 * hw + .03 * nz(u * 4, w * 4, 2) for c, hw, b in LOBES), (u - 3.15) * 2, (6.85 - u) * 2, (2.475 - w) * 2)
def cd(u, w): e = cf(u, w); return .040 + .105 * sm(e, -.02, .55) + .050 * nz(u * 1.6, w * 1.6, 7) + .15 * sm(w, 2.05, 2.48) + .10 * (sm(u, 3.45, 3.12) + sm(u, 6.55, 6.88)) * sm(w, 1.4, 2.2)
hs = comb(lambda u, w, h: V((3.945 - h, u, w)), True, cf, cd, 3.14, 6.90, .80, 2.50, 11)
wall = lambda u: (lambda z: 3.945 - (cd(u, z) if cf(u, z) > 0 else cd(u, next(b for b in [z + .02 * k for k in range(80)] if cf(u, b) > 0))) - .004)
CELLS = []
for u, w, e in R.sample(hs, len(hs)):
    if len(CELLS) < 90 and .05 < e and w < 2.2 and all(hypot(u - a, w - b) > .10 for _, a, b in CELLS): CELLS.append((3.945 - cd(u, w), u, w))
for y, sg, sd in ((3.155, 1, 61), (6.845, -1, 73)):                            # it has gone round both corners too
    f = lambda u, w: min((w - 1.02) - .92 * (3.95 - u) + .10 * nz(u * 3, w * 3, sd) + .05 * sin(u * 11 + sd), (3.97 - u) * 2, (2.475 - w) * 2); d = lambda u, w: .022 + .075 * sm(f(u, w), 0, .45) + .06 * sm(u, 3.55, 3.95)
    h2 = comb(lambda u, w, h: V((u, y + sg * h, w)), sg > 0, f, d, 2.55, 3.95, 1.0, 2.50, sd, .3); R.shuffle(h2); got = []
    for u, w, e in h2:
        if len(got) < 7 and all(abs(u - a) > .10 for a in got):
            got.append(u); L = .10 + R.random() * .22; n0 = len(hon.v); drip((0, u, w - .03), L, .008 + R.random() * .005, lambda z: d(u, max(z, w - .05)) + .002, flat=.25); hon.v[n0:] = [(q[1], y + sg * q[0], q[2]) for q in hon.v[n0:]]
            if sg > 0: hon.f = [t[::-1] if min(t) >= n0 else t for t in hon.f]          # (that turned them inside out)
R.shuffle(hs); used = []
for u, w, e in hs:                                                           # some cells were too full
    if len(used) > 34: break
    if any(abs(u - a) < .075 and abs(w - b) < .4 for a, b in used): continue
    L = .07 + R.random() ** 2 * .34; used.append((u, w)); drip((0, u, w - .030), L, .0075 + R.random() * .006, wall(u), flat=.25)
for c, hw, b in LOBES:                                                        # and off the bottom of every lobe
    for k in range(2 if hw < .34 else 3): u = c + (R.random() - .5) * hw * .8; z0 = b + .62 * ((u - c) / hw) ** 2 * hw + .055; L = .10 + R.random() * .13; drip((0, u, z0), L, .010 + R.random() * .006, wall(u), fall=.70)
for x, cy, hw, hh, sd in ((3.10, 3.42, .27, .46, 21), (3.02, 6.52, .30, .54, 33), (3.36, 4.02, .17, .27, 47)):        # three more hang from the ceiling by themselves
    f = lambda u, w: min(hh * sqrt(max(0, 1 - ((u - cy) / hw) ** 2)) - (2.46 - w) + .02 * nz(u * 6, w * 6, sd), 2.475 - w) if abs(u - cy) < hw else -1
    d = lambda u, w: .018 + .034 * sm(f(u, w), 0, .22); a = comb(lambda u, w, h: V((x - h, u, w)), True, f, d, cy - hw - .05, cy + hw + .05, 1.85, 2.50, sd, .2); comb(lambda u, w, h: V((x + h, u, w)), False, f, d, cy - hw - .05, cy + hw + .05, 1.85, 2.50, sd, .2)
    for k in range(3): u = cy + (k - 1) * hw * .42 + R.random() * .03; zb = 2.46 - hh * sqrt(max(0, 1 - ((u - cy) / hw) ** 2)); drip((0, u, zb + .05), .10 + R.random() * .11, .011, lambda z: x, fall=.46)
wax.make('comb', 'wax'); hon.make('honey', 'honey')
# a bench under it, with pots set where it drips, and what missed them
for i in range(2): beam((3.66 + i * .135, 3.20, .655), (3.66 + i * .135, 6.80, .655), .130, .032, 'raw', (.92, .76, .56), up=(0, 0, 1))
for y in (3.35, 4.4, 5.6, 6.65): beam((3.64, y, .42), (3.64, y, .645), .05, .05, 'beam'); beam((3.84, y, .42), (3.84, y, .645), .05, .05, 'beam')
POT = [(0, 0), (.055, 0), (.078, .022), (.086, .07), (.078, .125), (.060, .148), (.066, .160), (.066, .168), (.055, .168), (.052, .145), (0, .130)]; ph = Soup()
for i, (y, k) in enumerate(((3.40, 1.0), (3.66, .8), (3.97, 1.2), (4.30, .9), (5.72, .85), (6.06, 1.25), (6.36, .9), (6.64, 1.05))):
    x = 3.72 + (i % 2) * .03; jar((x, y, .672), [(a * k, b * k) for a, b in POT], *R.choice((((.88, .80, .64), 'glaze', 32, (.74, .38, .07)), ((.46, .28, .16), 'glaze', 32, (.86, .72, .48)), ((.93, .88, .78), 'glaze', 32, (.70, .34, .06)))))
    n = 24; hz = .672 + .156 * k; ph.add([(x + cos(a / n * tau) * .056 * k * q, y + sin(a / n * tau) * .056 * k * q, hz + d) for q, d in ((1, 0), (.6, .003)) for a in range(n)] + [(x, y, hz + .005)], [(a, (a + 1) % n, n + (a + 1) % n, n + a) for a in range(n)] + [(n + a, n + (a + 1) % n, 2 * n) for a in range(n)], (.96, .56, .09))
    for q in range(1 + i % 3):                                               # over the lip and down the side
        a = pi + (R.random() - .5) * 2.0; m = 9; L = .05 + R.random() * .07; prof = lambda z: .060 + .028 * sin(min(1, max(0, (.150 - z) / .10)) * pi / 2); vs = []
        for j in range(17):
            t = .74 * j / 8 if j <= 8 else .74 + .26 * sin((j - 8) / 8 * pi / 2); z = .172 - L * t; w = .0078 * (1 - .35 * sm(t, 0, .5) + .75 * sm(t, .45, .86)) * sqrt(max(.002, 1 - max(0, (t - .84) / .16) ** 2))
            for b in range(7): f = b / 6 * 2 - 1; r_ = (prof(z) if z < .158 else .068 - (.172 - z) * .1) + .0055 * sqrt(max(0, 1 - f * f)); ang = a + f * w / .08; vs.append((x + cos(ang) * r_ * k, y + sin(ang) * r_ * k, .672 + z * k))
        ph.add(vs, [(j * 7 + b, j * 7 + b + 1, j * 7 + b + 8, j * 7 + b + 7) for j in range(16) for b in range(6)], (.97, .60, .11))
for cy, w in ((4.62, .17), (5.35, .13)):                                      # a puddle that has reached the edge
    n = 28; ph.add([(3.62 + .07 * (1 + cos(a / n * tau)) + .02 * nz(a * .7, cy), cy + sin(a / n * tau) * w * (1 + .25 * nz(a * .5, 3, cy)), .6715 + h) for h, in ((.001,),) for a in range(n)] + [(3.69 + .045 * cos(a / n * tau), cy + sin(a / n * tau) * w * .72, .6765) for a in range(n)], [(a, (a + 1) % n, n + (a + 1) % n, n + a) for a in range(n)] + [tuple(range(n, 2 * n))], (.95, .54, .08))
ph.make('pools', 'honey')

# ================================================================ Usu: the moon, where every rabbit learned the trade
S = -1; YC, ZC, RM = 2.90, 1.60, .74; X0_ = -3.80
PW = (4.56 - 1.24) / 6; FX = lambda y: -3.915 + .062 * abs(((y - 1.24) / PW + 1) % 2 - 1)      # six folding panels
def night(u, v): y = 1.24 + 3.32 * u; return V((FX(y), y, .50 + 1.89 * v))
o = quadsheet('byobu', night, 96, 40, 'silk', (1, 1, 1), (3.32, 1.89)); ca = o.data.color_attributes['Color']
for l in o.data.loops:
    p = o.data.vertices[l.vertex_index].co; t = (p.z - .5) / 1.89; d = hypot(p.y - YC, p.z - ZC); c = mix3((.105, .215, .330), (.035, .060, .170), sm(t, .05, .85)); c = mix3(c, (.26, .34, .42), .75 * exp(-max(0, d - RM) / .22)); k = 1 + .16 * nz(p.y * 3, p.z * 9, 2) + .10 * nz(p.y * 20, p.z * 20, 4); ca.data[l.index].color_srgb = (*[x * k for x in c], 1)
for i in range(7): y = 1.24 + PW * i; beam((FX(y) + .012, y, .47), (FX(y) + .012, y, 2.41), .030, .022, 'lacquer', bev=.003, var=0)
for i in range(6):
    a, b = 1.24 + PW * i, 1.24 + PW * (i + 1)
    for z in (.485, 2.395): beam((FX(a) + .012, a, z), (FX(b) + .012, b, z), .022, .030, 'lacquer', bev=.003, var=0)
fl = Soup()                                                                   # flecks of gold leaf
for i in range(300):
    y, z = 1.27 + R.random() * 3.26, .55 + 1.8 * R.random() ** .8; 
    if hypot(y - YC, z - ZC) < RM * .97: continue
    a, w = R.random() * 6, .0035 + R.random() ** 3 * .013; slope = .062 / PW * (1 if ((y - 1.24) / PW) % 2 < 1 else -1); fl.add([(FX(y) + .0022 - slope * 0 + (cos(a + k * pi / 2) * w) * slope * -1 * -1 * 0 + .0015, y + cos(a + k * pi / 2) * w, z + sin(a + k * pi / 2) * w) for k in range(4)], [(0, 1, 2, 3)], (1, .92, .74))
fl.make('flecks', 'gold', False)
def mist(y, z, w, h, x, d=.020):
    """a bank of gilded cloud, as painters lay it: a long bar with round ends"""
    out = craft.rrect(w, h, h * .4999, 9); o = craft.slab('mist', out, d, (x, y, z), 'YZ', M['gold'], bevel=min(d, h) * .42, segs=3); box_uv(o, .5); paint(o, (1, .95, .84), .06); return o
for y, z, w, h, x in ((1.62, 1.02, .78, .085, .045), (1.90, .935, .84, .085, .070), (1.55, .85, .66, .085, .045), (1.72, 2.12, .60, .070, .045), (1.45, 2.05, .44, .070, .065), (1.98, 2.045, .34, .070, .070), (4.05, 1.16, .84, .085, .070), (4.28, 1.075, .56, .085, .045), (3.95, .99, .70, .085, .090), (4.20, 1.98, .66, .070, .045), (4.00, 1.905, .50, .070, .070), (3.60, .86, .80, .080, .150), (2.22, .80, .72, .080, .150)): mist(y, z, w, h, -3.90 + x)
mo, CRAT = Soup(), []; mo.keep = 1
while len(CRAT) < 44:
    a, r, s_ = R.random() * tau, sqrt(R.random()) * .93, .018 + R.random() ** 3 * .115; p = (cos(a) * r, sin(a) * r)
    if all(hypot(p[0] - q[0], p[1] - q[1]) > (s_ + q[2]) * .9 for q in CRAT): CRAT.append((*p, s_))
NA, NR = 176, 74; vs, cs = [], []
for j in range(NR + 1):
    r = sin(j / NR * pi / 2)
    for i in range(NA):
        a = i / NA * tau; u, w = cos(a) * r, sin(a) * r; h = .155 * sqrt(max(0, 1 - r * r)); mar = sm(nz(u * 1.5 + 4, w * 1.5, 3) + .35 * nz(u * 4, w * 4, 8) + .12 * nz(u * 11, w * 11, 2), .02, .30); c = mix3((1.0, .955, .84), (.70, .655, .575), mar * .85); k = 1 + .05 * nz(u * 16, w * 16, 6)
        for cx, cz, q in CRAT:
            d = hypot(u - cx, w - cz) / q
            if d < 1.7: rim = exp(-((d - 1) / .16) ** 2); bowl = 1 - sm(d, .55, 1.0); h += (.05 + q * .30) * q * (rim * .9 - bowl * .8) * .75; k += .11 * rim - .12 * bowl
        h += .0022 * nz(u * 30, w * 30, 1); vs.append((X0_ + h, YC + u * RM, ZC + w * RM)); cs.append(tuple(x * k for x in c))
mo.add(vs, [(j * NA + i, (j + 1) * NA + i, (j + 1) * NA + (i + 1) % NA, j * NA + (i + 1) % NA) for j in range(NR) for i in range(NA)], cs); mo.make('moon', 'moon')
paint(tube('hoop', [(X0_ - .004, YC + cos(i / 40 * tau) * (RM + .008), ZC + sin(i / 40 * tau) * (RM + .008)) for i in range(40)], .011, M['bamboo'], cyclic=True, bevel_res=2, res=3), (.9, .78, .6))
def ball(sp, p, r, c, sq=1.0, n=10):
    vs = [(p[0], p[1], p[2] + r * sq)]; 
    for j in range(1, n // 2 + 1): t = pi * j / (n // 2 + 1); vs += [(p[0] + sin(t) * cos(i / n * tau) * r, p[1] + sin(t) * sin(i / n * tau) * r, p[2] + cos(t) * r * sq) for i in range(n)]
    vs.append((p[0], p[1], p[2] - r * sq)); m = n // 2; e = len(vs) - 1; sp.add(vs, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + j * n + i, 1 + (j + 1) * n + i, 1 + (j + 1) * n + (i + 1) % n, 1 + j * n + (i + 1) % n) for j in range(m - 1) for i in range(n)] + [(e, 1 + (m - 1) * n + (i + 1) % n, 1 + (m - 1) * n + i) for i in range(n)], c)
WH, PK, GR = (.97, .95, .90), (.95, .66, .68), (.70, .80, .52); mb = Soup()   # mochi-bana: willow twigs with rice cake pinched onto them
for bx, by, n in ((-3.10, 1.58, 9), (-3.02, 4.22, 9), (-3.42, 2.02, 6), (-3.40, 3.80, 6)):
    for i in range(n):
        a = R.random() * tau; o_, L = .10 + R.random() * .26, .38 + R.random() * .46; pts = []
        for k in range(11): t = k / 10; pts.append((bx + cos(a) * o_ * sin(t * pi * .62) * 1.0, by + sin(a) * o_ * sin(t * pi * .62) * 1.25, 2.40 + .05 * sin(t * pi) - L * t ** 1.55))
        paint(tube('twig', pts, .0032, M['rope'], bevel_res=1, res=2), (.62, .46, .34), .1)
        for k in range(int(L / .042)):
            t = .20 + .80 * (k + .5) / int(L / .042); q = t * 10; j = min(9, int(q)); p = V(pts[j]).lerp(V(pts[j + 1]), q - j); ball(mb, p + V((R.random() - .5, R.random() - .5, 0)) * .006, .0125 + R.random() * .0065, R.choice((WH, WH, PK, PK, GR)) if i % 4 else WH, .9, 8)
mb.make('mochibana', 'food')
def stand(x, y, z, w=.24):                                                    # an offering stand of plain wood
    for a, b in (((-w * .33, -w * .33), (w * .33, -w * .33)), ((-w * .33, w * .33), (w * .33, w * .33)), ((-w * .33, -w * .33), (-w * .33, w * .33)), ((w * .33, -w * .33), (w * .33, w * .33))): beam((x + a[0], y + a[1], z + .065), (x + b[0], y + b[1], z + .065), .008, .13, 'raw', (1.06, .94, .80), bev=.002)
    o = box('sanbo', (w, w, .012), (x - w / 2, y - w / 2, z + .13), M['raw'], bevel=.003); box_uv(o, .6); paint(o, (1.08, .96, .82), .04)
    for a, b in (((-w / 2, -w / 2), (w / 2, -w / 2)), ((-w / 2, w / 2), (w / 2, w / 2)), ((-w / 2, -w / 2), (-w / 2, w / 2)), ((w / 2, -w / 2), (w / 2, w / 2))): beam((x + a[0], y + a[1], z + .153), (x + b[0], y + b[1], z + .153), .007, .028, 'raw', (1.05, .93, .79), bev=.002)
    return z + .143
for y0, y1 in ((1.30, 2.24), (3.92, 4.52)): beam((-3.66, y0, .80), (-3.66, y1, .80), .30, .034, 'raw', (.92, .78, .60)); [beam((-3.66, y, .42), (-3.66, y, .785), .06, .06, 'beam') for y in (y0 + .08, y1 - .08)]
dg = Soup(); z = stand(-3.64, 1.98, .817); r = .033
for l, m in enumerate((3, 2, 1)):
    for i in range(m):
        for j in range(m): ball(dg, (-3.64 + (i - (m - 1) / 2) * r * 2.0, 1.98 + (j - (m - 1) / 2) * r * 2.0, z + r * .92 + l * r * 1.45), r, WH, .93, 16)
z = stand(-3.64, 4.20, .817); ball(dg, (-3.64, 4.20, z + .042), .095, WH, .50, 28); ball(dg, (-3.64, 4.20, z + .120), .066, PK, .54, 24)
for i in range(3):                                                            # daifuku on a leaf-green tray, dusted
    for j in range(2): ball(dg, (-3.70 + j * .085, 1.42 + i * .09, .845), .038, (WH, PK, GR)[(i + j) % 3], .72, 16)
dg.make('dango', 'food'); put_ = lathe('mikan', [(0, 0), (.020, .002), (.030, .016), (.029, .030), (.016, .042), (0, .040)], (-3.64, 4.20, z + .152), M['food'], 20); paint(put_, (.96, .52, .09))
su = Soup()                                                                   # pampas grass in two tall jars
for vx, vy, lean in ((-3.62, 1.36, 1), (-3.55, 4.44, -1)):
    jar((vx, vy, .42), [(0, 0), (.075, 0), (.105, .06), (.112, .18), (.085, .33), (.050, .41), (.062, .45), (.052, .45), (0, .40)], (.20, .25, .30), drip=(.80, .82, .78))
    for i in range(9):
        a = -.5 + R.random() * 1.0; H = .85 + R.random() * .45; bend = .12 + R.random() * .26; f = lambda t: V((vx + .05 + a * .28 * t + .10 * t * t, vy + lean * bend * t * t * 1.5 + a * .16 * t, .84 + H * t - bend * .5 * t ** 3)); paint(tube('stem', [f(k / 7) for k in range(8)], .0030, M['food'], bevel_res=1, res=2), (.62, .52, .26), .15)
        for q in range(30):                                                  # the plume: thirty threads, each its own way
            t0 = .74 + .26 * q / 30; p = f(t0); l = .13 * (1.15 - .6 * (q / 30)); sd = 1 if q % 2 else -1; dy, dx = sd * (.35 + R.random() * .4) + lean * .5, (R.random() - .3) * .8; w = .0032; c = mix3((.93, .84, .66), (.74, .58, .42), R.random() * .7); g = [p + V((dx * l * s_, dy * l * s_, l * (.75 * s_ - .95 * s_ * s_))) for s_ in (0, .33, .66, 1)]
            su.add([v_ + V((0, 0, d * w * (1 - .6 * k / 3))) for k, v_ in enumerate(g) for d in (-1, 1)], [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(3)], c)
su.make('susuki', 'leaf')

# ================================================================ Saru: nobody planted it
lv = Soup(); lv.keep = 1
def place(o, d, up, k):
    """a frame for a leaf: grows along d, its face towards up"""
    d = V(d).normalized(); up = V(up); up = (up - d * up.dot(d)).normalized(); s = d.cross(up); return lambda x, y, z: V(o) + (s * x + d * y + up * z) * k
def leaf(fr, w, col, vein, n=8, m=2, cup=.12, droop=.35, tip=1.6, heart=.0, sd=0, fingers=None, join=.4, taper=.5):
    """one leaf. uv: across (0..1), along (0..1). fingers: how many a side (or where the wind has torn it), free beyond `join`"""
    W = 2 * m + 1; vs, cs, us, fs = [], [], [], []; cutsT = [j / n for j in range(n + 1)] if not fingers else None
    if fingers:
        B_ = [k / fingers for k in range(fingers + 1)] if isinstance(fingers, int) else [0] + sorted(fingers) + [1]; q_ = max(2, round(n / (len(B_) - 1))); rows = [(a + (b - a) * k / q_, (a + b) / 2, (k / q_) * 2 - 1) for a, b in zip(B_[:-1], B_[1:]) for k in range(q_ + 1)]
    else: q_ = n; rows = [(t, t, 0) for t in cutsT]
    for j, (t, tc, e) in enumerate(rows):
        half = w * (sin(pi * min(1, t ** (1 / tip) * .97 + .03)) ** .75 + heart * exp(-((t - .13) / .13) ** 2))
        for i in range(-m, m + 1):
            f = i / m; a = abs(f); s_ = max(0, (a - join) / (1 - join)) if fingers else 0; tt = tc + (t - tc) * (1 - taper * s_ ** 1.4); x = half * f * (1 - .16 * s_ * e * e)
            y = tt - heart * .34 * a ** 1.4 * exp(-((t - .02) / .16) ** 2) + (.13 * a * a if fingers and isinstance(fingers, int) else .03 * a); z = cup * w * f * f * 1.6 - droop * tt * tt + .020 * nz(t * 6 + sd, f * 2, 5) + (.05 * s_ * nz(tc * 9 + sd, f, 2) if fingers else 0) - .10 * s_ * s_ * w * (1 if fingers else 0)
            vs.append(fr(x, y, z)); us.append(((f + 1) / 2, tt)); k = 1 + .22 * nz(t * 3 + sd, f * 2, 9); cs.append(tuple(c * k for c in mix3(col, vein, .75 if i == 0 else .10 * a)))
    fs = [(j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i) for j in range(len(rows) - 1) if (j + 1) % (q_ + 1) or not fingers for i in range(2 * m)]; lv.add(vs, fs, cs, us)
G1, G2, G3, VE = (.20, .36, .13), (.10, .27, .13), (.38, .47, .17), (.60, .66, .36)
o = quadsheet('moss', lambda u, v: V((-3.93 + .05 + .10 * nz(u * 7, v * 5, 1) + .05 * nz(u * 17, v * 12, 3) + .16 * sm(v, .75, 1), 7.27 + 3.46 * u, .42 + 2.08 * v)), 70, 44, 'leaf', (1, 1, 1), (0, 0)); ca = o.data.color_attributes['Color']
for l in o.data.loops: p = o.data.vertices[l.vertex_index].co; k = .5 + .9 * max(0, nz(p.y * 9, p.z * 9, 2) + .4) ; ca.data[l.index].color_srgb = (.105 * k, .175 * k, .060 * k, 1)
for i in range(620):
    y, z = 7.30 + 3.40 * R.random(), .46 + 2.0 * R.random(); a = -pi / 2 + (R.random() - .5) * 2.4; k = .10 + R.random() * .13; dk = .34 + .30 * R.random()
    leaf(place((-3.80 + R.random() * .10, y, z), (.25 + R.random() * .4, cos(a), sin(a)), (1, (R.random() - .5) * .7, .5), k), .30, tuple(x * dk for x in R.choice((G1, G2, G3))), tuple(x * dk for x in VE), 5, 1, .14, .30, 1.6, .3, sd=i)
def fern(p, d, L, c):
    """a frond: a rib and its leaflets, each a little shorter than the last"""
    d = V(d).normalized(); up = V((1, 0, .3)); s_ = d.cross(up).normalized(); f = lambda t: V(p) + d * L * t - V((-.10, 0, .55)) * L * t * t * .62; paint(tube('rib', [f(k / 7) for k in range(8)], .0032, M['food'], bevel_res=1, res=2), (.34, .42, .16), .1)
    for q in range(34): t = .06 + .93 * q / 34; e = 1 if q % 2 else -1; leaf(place(f(t), s_ * e + d * (.35 + .5 * t), up, L * .27 * sin(pi * (t ** .7 * .93 + .06)) ** .8 + .008), .17, mix3(c, G3, .35 * R.random()), VE, 3, 1, .1, .25, 1.5, sd=q)
for y, k in ((7.55, 6), (8.15, 5), (8.75, 4), (9.30, 5), (9.95, 5), (10.45, 6)):
    for i in range(k): a = pi * (.12 + .76 * (i + .3 + .4 * R.random()) / k); fern((-3.66 + R.random() * .12, y, .44), (.30 + R.random() * .4, cos(a), sin(a) * 1.15), .46 + R.random() * .26, mix3(G1, G2, R.random()))
OUT = V((1, 0, 0))
def vine(p, r, c=(.62, .46, .30)): paint(tube('liana', p, r, M['rope'], bevel_res=2, res=4), c, .2)
for i in range(13):                                                          # lianas, as thick as a wrist, from beam to beam
    y0, y1 = 7.35 + R.random() * 3.3, 7.35 + R.random() * 3.3; z0, z1 = 2.46, .5 + R.random() * 1.7; sag = .15 + R.random() * .5; sd = R.random() * 9
    vine([(-3.76 + .10 * sin(t * 5 + sd) + .22 * (1 - t), y0 + (y1 - y0) * t + .06 * nz(t * 5, sd), z0 + (z1 - z0) * t - sag * sin(t * pi) * .5) for t in [k / 14 for k in range(15)]], .010 + R.random() * .017)
for i in range(72):                                                          # creepers with heart leaves, hanging where there was room; and round the corners
    y = 7.34 + 3.32 * (i + R.random()) / 46; x = -3.80 + R.random() * .42; turn = 0
    if i >= 46: turn = 1 if i % 2 else -1; q = ((i - 46) // 2 + R.random()) / 13; x = -3.62 + 1.25 * q; y = 9.0 - turn * (1.70 - R.random() * .07)
    F_ = V((1, 0, 0)) if not turn else V((.35, turn, 0)); S_ = V((0, 1, 0)) if not turn else V((-turn, .35 , 0)); z = 2.46 - (R.random() * .5 if x < -3.6 else 0); L = (.35 + R.random() * 1.15) * (1 if not turn else 1.15 - .8 * q); L = min(L, z - .55); sd = R.random() * 40; far = 1 if x > -3.55 else 0; P_ = lambda t: V((x + .05 * nz(t * 3, sd), y + .08 * nz(t * 3, sd, 4), z - L * t)); vine([P_(k / 8) for k in range(9)], .0032, (.42, .52, .24)); n = int(L / .052); base = R.choice((G1, G1, G2, G3))
    for k in range(n):
        t = (k + .6) / n; p = P_(t); s_ = 1 if k % 2 else -1; sz = (.062 + R.random() * .060) * (1.1 - .45 * t); leaf(place(p, F_ * (.10 + R.random() * .35) + S_ * (s_ * (.35 + R.random() * .6)) + V((0, 0, -.75 - R.random() * .4)), F_ + S_ * (s_ * (.1 + .3 * R.random())) + V((0, 0, .30 + R.random() * .3)), sz), .40, mix3(base, G3, R.random() * .4), VE, 7, 2, .16, .24, 1.75, .62, sd=k + sd)
def split(p, d, up, k, c):                                                    # monstera
    leaf(place(p, d, up, k), .44, c, VE, 24, 5, .10, .34, 1.62, .55, sd=R.random() * 30, fingers=8, join=.36, taper=.62)
for y, z, dy, dz, k in ((7.42, 1.95, .5, .5, .44), (7.40, 1.45, .7, .0, .40), (7.62, 2.25, .5, -.4, .40), (7.95, 1.75, -.1, .7, .34), (7.85, 1.18, .5, -.3, .36), (8.30, 2.28, .3, -.6, .38), (8.72, 2.34, -.2, -.6, .34), (9.30, 2.34, .3, -.6, .34), (9.72, 2.26, -.3, -.6, .40), (10.10, 1.82, .2, .6, .36), (10.38, 2.20, -.5, -.3, .42), (10.55, 1.55, -.7, .1, .42), (10.30, 1.15, -.5, -.2, .36), (10.62, 1.98, -.6, .5, .38), (8.15, .95, .2, .5, .32), (9.95, .95, -.2, .5, .32), (8.42, 1.62, -.4, .3, .30), (9.66, 1.45, .4, .2, .30)):
    x = -3.72 + R.random() * .20; vine([(x - .10, y - dy * .10, z - .22), (x - .02, y - dy * .04, z - .10), (x, y, z)], .0065, (.40, .55, .24)); split((x, y, z), (.30, dy, dz * .55 - .25), (1, -dy * .15, .42), k, mix3(G2, G1, R.random()))
for y, z, dy, k, w in ((7.40, .60, .50, 1.25, .13), (7.36, .70, .22, 1.45, .14), (7.52, .55, .85, 1.05, .12), (10.60, .60, -.50, 1.25, .13), (10.64, .70, -.22, 1.45, .14), (10.48, .55, -.85, 1.05, .12), (7.60, .50, .05, 1.2, .12), (10.40, .5, -.05, 1.2, .12)):       # banana leaves, taller than anyone
    fr = place((-3.66 + R.random() * .1, y, z), (.30, dy, 1.0), (1, -dy * .4, -.1), k); leaf(lambda x, y_, z_: fr(x, y_, -z_ * .9 + .0), w, mix3(G1, G3, .35 + R.random() * .4), (.78, .82, .44), 30, 4, .42, -.42, 1.35, sd=R.random() * 30, fingers=[R.random() * .9 + .06 for _ in range(9)], join=.22, taper=.16)
lv.make('leaves', 'leaf')
fr_ = Soup()
def bananas(p, n=8, tiers=2, k=1.0):
    vine([(p[0] - .02, p[1], 2.46), (p[0], p[1] + .01, (p[2] + 2.46) / 2), p], .007 * k, (.42, .50, .24))
    for q in range(tiers):
        for i in range(n):
            a = (i + .5 * (q % 2)) / n * tau; o_ = V((cos(a), sin(a), 0)); m, s_ = 8, 9; L = (.150 + R.random() * .02) * k; vs, cs = [], []; tn = R.random()
            for j in range(s_ + 1):
                t = j / s_; b = -.25 + 1.75 * t; c = V(p) + V((0, 0, -.055 * q * k)) + o_ * (L * (.18 + .52 * sin(t * 1.75))) + V((0, 0, L * (-.25 * t + .62 * t * t) - .01)); rr = .0165 * k * min(1, .30 + sin(min(1, t * 1.12) * pi) ** .5 * .75) * (1 if t < .97 else .5); d = (o_ * cos(b) + V((0, 0, sin(b) * .7 - .2))).normalized(); s1 = d.cross(V((-sin(a), cos(a), 0))).normalized(); s2 = d.cross(s1)
                for e in range(m): g = e / m * tau; vs.append(c + (s1 * cos(g) + s2 * sin(g)) * rr * (1 + .07 * cos(g * 5))); cs.append(mix3(mix3((.96, .76, .13), (.72, .74, .20), .5 * tn), (.30, .20, .08), sm(t, .93, 1) + .7 * (1 - sm(t, 0, .07))))
            fr_.add(vs, [(j * m + e, j * m + (e + 1) % m, (j + 1) * m + (e + 1) % m, (j + 1) * m + e) for j in range(s_) for e in range(m)] + [tuple(range(s_ * m, s_ * m + m))], cs)
for p, n, t, k in (((-3.42, 7.86, 1.60), 9, 3, 1.15), ((-3.46, 10.14, 1.66), 9, 3, 1.15), ((-3.30, 8.42, 2.06), 7, 2, .9), ((-3.34, 9.66, 2.10), 7, 2, .9), ((-3.55, 10.55, 1.20), 8, 2, 1.0)): bananas(p, n, t, k)
fr_.make('bananas', 'food')
source('lemon', os.path.join(ROOT, 'public', 'assets', 'models', 'lemon.glb'), ['Lemon_Whole'], size=.092, tris=420); source('mango', os.path.join(ROOT, 'public', 'assets', 'models', 'fruit.glb'), ['Mangos_Whole'], size=.135, tris=600); source('muscat', os.path.join(ROOT, 'public', 'assets', 'models', 'fruit.glb'), ['Muscat_Mesh'], size=.032, tris=120); source('lychee', os.path.join(SRC, 'models', 'food_lychee_01', 'food_lychee_01.gltf'), None, size=.04, tris=160); source('pomegranate', os.path.join(SRC, 'models', 'food_pomegranate_01', 'food_pomegranate_01.gltf'), None, size=.10, tris=420)
def hang(key, y, z, x=-3.44, k=1.0): vine([(x - .03, y, z + .34), (x - .01, y + .01, z + .17), (x, y, z + .03)], .0038, (.42, .50, .24)); d = SOURCES[key][1]; put(key, Matrix.Translation((x, y, z - max(d) * .30 * k)) @ Matrix.Rotation(1.35 + R.random() * .3, 4, 'Y') @ Matrix.Rotation(R.random() * 6, 4, 'X'), k=k)
for key, y, z in (('mango', 8.12, 1.30), ('mango', 8.22, 1.42), ('mango', 9.90, 1.28), ('mango', 7.52, 1.78), ('mango', 10.50, 1.86), ('pomegranate', 8.62, 1.98), ('pomegranate', 9.42, 2.02), ('pomegranate', 7.72, 1.12), ('lemon', 9.22, 2.16), ('lemon', 8.92, 2.20), ('lemon', 10.32, 1.44), ('lemon', 7.98, 2.06), ('pomegranate', 10.02, 2.10)): hang(key, y, z, -3.46 + R.random() * .16)
for y, z, key, n in ((8.28, 1.02, 'lychee', 15), (9.80, 1.80, 'muscat', 34), (7.60, 1.46, 'muscat', 34), (10.36, .98, 'lychee', 15), (9.10, 2.24, 'muscat', 26)):
    vine([(-3.42, y, z + .30), (-3.40, y, z + .15), (-3.40, y, z)], .004, (.42, .50, .24)); d = max(SOURCES[key][1])
    for i in range(n): t = i / n; a = i * 2.4; r = d * (1.45 * (1 - t) ** .7 + .1); put(key, Matrix.Translation((-3.40 + cos(a) * r, y + sin(a) * r, z - d * 5.2 * t)) @ Matrix.Rotation(R.random() * 6, 4, 'X') @ Matrix.Rotation(R.random() * 6, 4, 'Z'))
for y, z, x in ((8.02, 1.86, -3.52), (10.00, 1.42, -3.50), (9.34, 1.86, -3.58)): lantern((x, y, z), .075, .17)          # somebody hung lamps in it
CAMS_W = dict(eggs=(.75, 5.0, 1.36, 3, 5.0, 1.36, 62), flour=(-.80, 2.9, 1.36, -3, 2.9, 1.36, 62), fruit=(-.80, 9.0, 1.36, -3, 9.0, 1.36, 62), comb=(2.5, 3.9, 1.5, 3.9, 3.7, 1.5, 55), leaves=(-2.3, 8.2, 1.6, -3.9, 7.9, 1.6, 55))
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'market_out.py')).read())
