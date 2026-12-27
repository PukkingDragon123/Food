"""Cuts and sews everything the mascot can wear instead of his kimono: apron, dungarees, hoodie, festival coat, padded vest, smart suit.
Every piece is measured on his own body field, so it sits on him exactly and moves with the same rig. Writes a raw glb for press.mjs. python3 suits.py out.glb [--draft] [--look prefix]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from critter import *; from sew import shade; from functools import lru_cache
bpy.ops.wm.read_factory_settings(use_empty=True); OUT = next(a for a in sys.argv[1:] if a.endswith('.glb'))
ax, (X, Y, Z) = grid(-.76, .76, -.02, .92, -.50, .40); X, Y, Z = (q.astype(np.float32) for q in (X, Y, Z)); x, y = X[:, :, 0], Y[:, :, 0]; up = lambda a: a[:, :, None]; A, a = np.abs(X), np.abs(x)
E = lambda v, c, w: np.exp(-(((v - c) / w) ** 2))
RIP = {
    'tee': .0045 * np.sin(x * 24 + 1.3) * ss(.34, .10, y) + .0035 * np.sin(x * 15 + y * 23 + 2 * np.sin(y * 8)),
    'apron': .0110 * np.sin(x * 21 + .6 + .5 * np.sin(x * 9)) * ss(.33, .12, y) + .0030 * np.sin(x * 13 + y * 11),
    'denim': .0050 * np.sin(x * 19 + y * 9 + .4) * ss(.40, .16, y) + .0030 * np.sin(x * 33 + 2 * np.sin(y * 14)),
    'fleece': .0125 * np.sin(y * 27 + 1.2 * np.sin(x * 6 + .6) + .4) * ss(.52, .26, y) + .0060 * np.sin(x * 14 + y * 13),
    'coat': .0085 * np.sin(x * 23 + .9) * ss(.36, .14, y) + .0030 * np.sin(x * 17 + y * 21),
    'quilt': .0230 * np.abs(np.sin(y * 34 + .3)) ** .60 - .010, 'wool': .0030 * np.sin(x * 13 + y * 17 + .4) + .0035 * np.sin(x * 21 + .5) * ss(.30, .13, y), '': 0 * x}
@lru_cache(None)
def hull(o, rip='', flare=.012): fl = flare * ss(.42, .09, y); H = .284 + (flare + .010) * ss(.45, .09, y); return pillow(up(soft(rbox(x, y, 0, .43, .458, .345, .11) - fl) - o), Z, up(H + RIP[rip]) + o, .20).astype(np.float32)
@lru_cache(None)
def arm(o, puff=0.): w = puff * np.sin(a * 64 + 1.1 * np.sin(y * 17)); return pillow(up(soft(rbox(a, y, .535, .565, .165, .150, .105)) - o), Z, .165 + o + up(w), .125).astype(np.float32)
@lru_cache(None)
def legs(o): f = np.full(X.shape, 9., np.float32); [f := smin(f, pillow(up(rbox(x, y, c, .165, .092, .165, .080) - o), Z, .150 + o, .090), .012) for c in LEGS]; return f.astype(np.float32)
def shell(out, inn, *cuts): f = np.maximum(out, -inn); [f := np.maximum(f, c) for c in cuts]; return f
def box(cx, cy, hx, hy, r, both=False): return up(rbox(a if both else x, y, cx, cy, hx, hy, r))
def meet(*f): g = f[0]; [g := np.minimum(g, q) for q in f[1:]]; return g
front = ss(-.10, .10, Z); FR, BK = -Z, Z                     # what is in front, what is behind
scoop = .528 + 1.02 * A ** 2; NECK = .728 * (1 - front) + scoop * front
def surface(px, py, f):                                      # how far forward the cloth is at one place
    i, j = int(np.argmin(np.abs(ax[0] - px))), int(np.argmin(np.abs(ax[1] - py))); k = np.nonzero(f[i, j] <= 0)[0]; return float(ax[2][k[-1]]) if len(k) else .3
def seg(p, q, r0, r1=None): p, q = np.array(p), np.array(q); d = q - p; t = np.clip(((X - p[0]) * d[0] + (Y - p[1]) * d[1] + (Z - p[2]) * d[2]) / (d @ d), 0, 1); return np.sqrt((X - p[0] - t * d[0]) ** 2 + (Y - p[1] - t * d[1]) ** 2 + (Z - p[2] - t * d[2]) ** 2) - (r0 + ((r1 if r1 is not None else r0) - r0) * t)
def disc(px, py, z, r, h): q = np.hypot(X - px, Y - py) - r; w = np.abs(Z - z) - h; return np.minimum(np.maximum(q, w), 0) + np.hypot(np.maximum(q, 0), np.maximum(w, 0)) - .004
def ell(cx, cy, cz, rx, ry, rz): return (np.sqrt(((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 + ((Z - cz) / rz) ** 2) - 1) * min(rx, ry, rz)
def line(p, q, wd): (x0, y0), (x1, y1) = p, q; L = np.hypot(x1 - x0, y1 - y0); u = ((A - x0) * (x1 - x0) + (Y - y0) * (y1 - y0)) / L; return np.maximum(np.abs(((A - x0) * (y1 - y0) - (Y - y0) * (x1 - x0)) / L) - wd, np.maximum(-u, u - L))
SUIT = {}
def part(suit, name, f, tris, arms=None, leg=False, blur=.7):
    o = make(name, *surf(f, ax, blur=blur), tris); rig(o, arms=arms is not None, legs=leg); SUIT.setdefault(suit, []).append(o); return o
# ---- a plain shirt that several of them go over
part('tee', 'tee', shell(hull(.012, 'tee'), hull(-.014), Y - NECK, .158 - Y), 5200); part('tee', 'tee_sl', shell(arm(.024, .003), arm(-.004), A - .602, .448 - A), 2600, arms=1); part('tee', 'tee_rib', shell(hull(.020, 'tee'), hull(-.006), Y - NECK - .004, NECK - .026 - Y), 2600)
# ---- straps shared by apron and dungarees: up from the bib along the neck, over the shoulder, and down to the waist behind
strap = lambda wd: np.where(Z > .02, line((.165, .478), (.452, .722), wd), line((.13, .33), (.440, .770), wd))
# ---- apron
bib = meet(box(0, .418, .215, .092, .035), box(0, .243, .372, .098, .055)); part('apron', 'ap_front', shell(hull(.038, 'apron', .034), hull(.018, 'apron', .034), bib, FR + .02), 5200); part('apron', 'ap_pocket', shell(hull(.050, 'apron', .034), hull(.032, 'apron', .034), box(0, .232, .165, .056, .030), FR + .02), 1500)
part('apron', 'ap_strap', shell(hull(.036), hull(.008), strap(.0175)), 2600); part('apron', 'ap_tie', shell(hull(.046, 'apron', .030), hull(.0), np.abs(Y - .338) - .0165, np.where(Z > .05, .345 - A, -9)), 2200)
# ---- dungarees: four short trouser legs, turned up once
part('dungarees', 'ov_pants', shell(meet(np.maximum(hull(.026, 'denim', .004), .150 - Y), legs(.026)), meet(np.maximum(hull(-.012), .163 - Y), legs(-.008)), Y - .352, .082 - Y), 8200, leg=True); part('dungarees', 'ov_cuff', shell(legs(.036), legs(.0), Y - .122, .078 - Y), 3600, leg=True); part('dungarees', 'ov_bib', shell(hull(.036, 'denim', .004), hull(.016, 'denim', .004), box(0, .418, .208, .088, .030), FR + .02), 2400); part('dungarees', 'ov_pocket', shell(hull(.047, 'denim', .004), hull(.030, 'denim', .004), np.maximum(box(0, .430, .098, .046, .018), up(np.abs(x) * .28 - (y - .376))), FR + .02), 1100)
part('dungarees', 'ov_strap', shell(hull(.034), hull(.006), strap(.0245)), 2600); part('dungarees', 'ov_band', shell(hull(.034, 'denim', .004), hull(.004), np.abs(Y - .345) - .017), 2400); zz = hull(.036, 'denim', .004); part('dungarees', 'ov_btn', meet(*[disc(s * px, py, surface(s * px, py, zz) + .004, r, .006) for s in (-1, 1) for px, py, r in ((.172, .476, .019), (.392, .300, .014))]), 1400, blur=.4)
# ---- hoodie
hem = .196; part('hoodie', 'hd_body', shell(hull(.036, 'fleece', .010), hull(-.012), Y - NECK + .010, hem - .012 - Y), 6600); part('hoodie', 'hd_sl', shell(arm(.036, .0075), arm(-.004), A - .640, .440 - A), 3600, arms=1); part('hoodie', 'hd_rib', shell(hull(.028, '', .004), hull(-.008), Y - hem, .148 - Y), 2800); part('hoodie', 'hd_cuff', shell(arm(.026), arm(-.004), A - .664, .634 - A), 1600, arms=1)
k = np.clip((Y - .215) / .125, 0, 1); part('hoodie', 'hd_pocket', shell(hull(.052, 'fleece', .010), hull(.030, 'fleece', .010), A - (.265 - .115 * k), Y - .342, .213 - Y, FR + .02), 2200)
d = np.abs(Y - NECK + .010); roll = np.maximum(hull(.030), -hull(-.010)); roll = np.where(np.isfinite(roll), np.hypot(np.maximum(hull(.034), 0), np.maximum(d - .020, 0)) - .024, 9); fold = .012 * np.cos(X * 26) * ss(.70, .50, Y); bag = np.maximum(smin(ell(0, .655, -.318, .350, .120, .098), ell(0, .545, -.330, .215, .135, .082), .10) + fold, -hull(.012)); hood = np.maximum(smin(roll, bag, .055), -hull(-.004)); part('hoodie', 'hd_hood', hood, 6200, blur=1.)
sf = hull(.040, 'fleece', .010); part('hoodie', 'hd_string', meet(*[f for s in (-1, 1) for f in (seg((s * .072, .516, surface(s * .072, .505, sf) + .012), (s * .083, .432 + s * .012, surface(s * .083, .432, sf) + .006), .0072), seg((s * .083, .432 + s * .012, surface(s * .083, .432, sf) + .006), (s * .084, .404 + s * .012, surface(s * .084, .410, sf) + .006), .0098))]), 1500, blur=.4)
# ---- festival coat, open in front, with the padded vest cut from the same pattern
edge = np.maximum(.112, (Y - .400) / .86); gap = np.where(Z > 0, edge - A, -9); ncut = Y - np.where(Z > 0, 9, .728); hc = lambda o, i, r, h: shell(hull(o, r, .030), hull(i, '', .030), gap, ncut, h - Y)
part('happi', 'hp_coat', hc(.024, -.008, 'coat', .172), 6800); part('happi', 'hp_collar', shell(hull(.040, '', .030), hull(.004), np.where(Z > 0, np.maximum(edge - A, A - edge - .066), np.maximum(.660 - Y, Y - .738)), .172 - Y), 4200); part('happi', 'hp_belt', shell(hull(.044, '', .020), hull(.0), np.abs(Y - .330) - .026), 2600)
part('vest', 'vs_coat', hc(.040, -.006, 'quilt', .190), 9000); part('vest', 'vs_edge', shell(hull(.050, '', .030), hull(.004), np.where(Z > 0, np.maximum(edge - A, A - edge - .026), np.maximum(.704 - Y, Y - .738)), .186 - Y), 3400); zv = hull(.050, '', .030); part('vest', 'vs_knot', meet(*[seg((-.125, q, surface(-.125, q, zv) + .004), (.125, q, surface(.125, q, zv) + .004), .0085) for q in (.350, .270)], *[ell(0, q, surface(.10, q, zv) + .008, .024, .019, .017) for q in (.350, .270)]), 1600, blur=.4)
# ---- smart suit
vee = np.maximum((Y - .318) / 1.02, -(Y - .262) * .62); jg = np.where(Z > 0, np.where(Y > .29, vee, np.where(Y < .262, -(Y - .262) * .62, -9)) - A, -9); lapd = np.where(Y > .29, (A - np.maximum((Y - .318) / 1.02, 0)) * .714, 9)
part('smart', 'jk_coat', shell(hull(.030, 'wool', .020), hull(-.002), jg, ncut, .150 - Y), 7600); wl = .030 + .058 * ss(.33, .52, Y); notch = np.maximum(np.abs((Y - .560) - (A - .33) * .35) - .012, .285 - A); part('smart', 'jk_lapel', shell(hull(.044, '', .020), hull(.026, '', .020), np.maximum(-lapd, lapd - wl), .318 - Y, Y - .735, -notch, FR + .0), 3400); part('smart', 'jk_neck', shell(hull(.044), hull(.0), np.maximum(.662 - Y, Y - .742), Z - .06), 1600)
part('smart', 'jk_sl', shell(arm(.030, .0035), arm(-.004), A - .640, .440 - A), 3200, arms=1); part('smart', 'jk_cuff', shell(arm(.020), arm(-.004), A - .662, .630 - A), 1400, arms=1); part('smart', 'jk_shcol', shell(hull(.036), hull(.010), np.maximum(line((.030, .520), (.330, .640), .024), .022 - A), FR + .02, np.where(A < .15, .5 * (A - .15) + (.505 - Y), -9)), 1800)
zt = hull(.020); tie = np.where(Y > .5, 9, np.maximum(A - (.030 + .042 * ss(.50, .37, Y)), (.318 + A * .70) - Y)); part('smart', 'jk_tie', meet(shell(hull(.034), hull(.012), tie, FR + .02), ell(0, .508, surface(0, .508, zt) + .012, .046, .031, .028)), 1800); zj = hull(.034, 'wool', .020); part('smart', 'jk_btn', meet(*[disc(0, q, surface(0, q, zj) + .004, .0175, .006) for q in (.286,)], *[disc(s * .615, q, .186 + .020, .009, .008) for s in (-1, 1) for q in (.52,)]), 900, blur=.4)
part('smart', 'jk_square', shell(hull(.048, '', .020), hull(.028, '', .020), up(np.maximum(np.abs(x - .315) - .040, .438 - y + 0 * x)), up(y - (.468 + .016 * np.abs(np.sin((x - .315) * 78)))), FR + .02), 700)
# ---- how much light reaches each fold, one outfit at a time
F = field_body(X, Y, Z); body = make('body', *surf(F, ax), 9000); R = 20 if '--draft' in sys.argv else 56; WITH = {'tee': [], 'apron': ['tee'], 'dungarees': ['tee'], 'hoodie': [], 'happi': ['tee'], 'vest': ['tee'], 'smart': ['tee']}
for k, l in SUIT.items(): shade(l, [body, *[o for w in WITH[k] for o in SUIT[w]]], rays=R, far=.20)
if '--look' in sys.argv:
    import math; from mathutils import Vector, Matrix; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 14; sc.cycles.use_denoising = True; sc.render.resolution_x = 460; sc.render.resolution_y = 480; W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.9, .85, .8, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .7
    def dye(o, c): m = bpy.data.materials.new('m'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = .9; o.data.materials.clear(); o.data.materials.append(m)
    dye(body, (.80, .13, .035)); main, trim, pale = (.035, .06, .17), (.85, .45, .10), (.85, .80, .72)
    for l in SUIT.values():
        for o in l: dye(o, trim if any(q in o.name for q in ('strap', 'tie', 'belt', 'btn', 'knot', 'string', 'square', 'pocket')) else pale if any(q in o.name for q in ('tee', 'shcol', 'cuff', 'rib')) and 'hd' not in o.name else (.02, .025, .06) if any(q in o.name for q in ('collar', 'edge', 'lapel', 'neck', 'rib', 'cuff')) else main)
    L = bpy.data.lights.new('k', 'AREA'); L.energy = 80; L.size = 1.2; lo = bpy.data.objects.new('k', L); lo.matrix_world = Matrix.Translation((-1.4, 2.2, 2.0)) @ (Vector((0, .5, 0)) - Vector((-1.4, 2.2, 2.0))).to_track_quat('-Z', 'Y').to_matrix().to_4x4(); bpy.context.collection.objects.link(lo); cam = bpy.data.cameras.new('c'); cam.lens = 74; co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co
    for k in WITH:
        if k == 'tee': continue
        for o in bpy.data.objects:
            if o.type == 'MESH': o.hide_render = not (o is body or o in SUIT[k] or any(o in SUIT[w] for w in WITH[k]))
        for i, (px, pz) in enumerate(((-.9, 3.6), (1.9, -3.2))): co.location = (px, .95, pz); f = (Vector((0, .47, 0)) - co.location).normalized(); r = f.cross(Vector((0, 1, 0))).normalized(); u = r.cross(f); co.matrix_world = Matrix(((r.x, u.x, -f.x, co.location.x), (r.y, u.y, -f.y, co.location.y), (r.z, u.z, -f.z, co.location.z), (0, 0, 0, 1))); sc.render.filepath = f"{sys.argv[sys.argv.index('--look') + 1]}_{k}_{i}.png"; bpy.ops.render.render(write_still=True)
bpy.data.objects.remove(body, do_unlink=True)
for o in bpy.data.objects: o.select_set(o.type == 'MESH')
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_attributes=True, export_yup=False, export_materials='NONE', export_animations=False, export_texcoords=False); print('KB', os.path.getsize(OUT) // 1024)
