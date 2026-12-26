"""Everything the floor plan and the stall need that is not already in the flat.
    blender -b --factory-startup --python tools/blender/build_decor.py -- models[:id,id] | icons[:id,id] | built[:id,..] | sheet
models  Poly Haven furniture at apartment size -> public/assets/decor/<id>.glb (origin: middle of its foot)
icons   portraits of the same, built = portraits of what already stands in the flat
sheet   the cyanotype the plan is drawn on: folded paper on a walnut desk
"""
import bpy, os, sys, math, json
import numpy as np
from mathutils import Vector, Matrix, noise as mnoise
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); ROOT = os.path.dirname(os.path.dirname(HERE))
ARGS = sys.argv[sys.argv.index('--') + 1:]; sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['none']
CAT = json.load(open(os.path.join(ROOT, 'src/decor/catalog.json')))

def meshes(objs): return [o for o in objs if o.type == 'MESH']
def bounds(objs):
    bpy.context.view_layer.update(); P = [o.matrix_world @ Vector(b) for o in meshes(objs) for b in o.bound_box]
    return Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)])

def models(only):
    import blib as B
    os.makedirs(os.path.join(ROOT, 'public/assets/decor'), exist_ok=True)
    for c in CAT:
        if only and c['id'] not in only: continue
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        r = B.import_ph(c['src'], (0, 0, 0), 0.0, c['scale'])
        if not r: continue
        if c.get('keep'):                            # scans that ship several of a kind: one of them is for sale
            for o in list(r.children):
                if not __import__('re').search(c['keep'], o.name): bpy.data.objects.remove(o)
        if c.get('stand'): r.rotation_euler[0] = math.pi / 2          # lies on its back in the scan: hang it up
        obs = meshes(bpy.data.objects); lo, hi = bounds(obs)
        # some scans come with loose parts laid out next to them (lids, spare drawers): keep what belongs together
        r.location = (-(lo.x + hi.x) / 2, -hi.y, -(lo.z + hi.z) / 2) if c['kind'] == 'wall' else (-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z); bpy.context.view_layer.update(); r.name = c['id']
        d = hi - lo; print('SIZE', c['id'], f'{d.x:.2f} x {d.y:.2f} x {d.z:.2f} m', len(obs), 'parts', flush=True)
        B.export_glb(os.path.join(ROOT, 'public/assets/decor', c['id'] + '.glb'))

def studio():
    import build_ui3d as K
    return K
def portrait(K, name, obs, lift=0.52, px=300):
    K.rig(8); lo, hi = bounds(obs); c = (lo + hi) / 2; s = 2.0 / max(hi - lo)
    for o in obs:
        if o.parent is None or o.parent not in obs: o.matrix_world = Matrix.Scale(s, 4) @ Matrix.Translation(-c) @ o.matrix_world
    bpy.context.view_layer.update(); d = Vector((0, -10, 10 * lift)).normalized(); right = Vector((1, 0, 0)); up = Vector((0, -d.z, -d.y)) * -1; up = Vector((0, d.z, -d.y)); P = []
    for o in meshes(obs):
        M = o.matrix_world; n = len(o.data.vertices); st = max(1, n // 3000); P += [M @ o.data.vertices[i].co for i in range(0, n, st)]
    sx = [p.dot(right) for p in P]; sy = [p.dot(up) for p in P]; span = max(max(sx) - min(sx), max(sy) - min(sy)) * 1.08; e = right * (max(sx) + min(sx)) / 2 + up * (max(sy) + min(sy)) / 2
    for o in K.sc.objects:
        if o.type == 'LIGHT': o.location += e
    K.snap('i_d_' + name, tuple(e + d * 20), span, px, look=tuple(e))
def purge(obs):
    for o in obs: bpy.data.objects.remove(o)
def load(path, names=None):
    b = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in b]
    return new
def icons(only):
    K = studio()
    for c in CAT:
        if only and c['id'] not in only: continue
        new = load(os.path.join(ROOT, 'public/assets/decor', c['id'] + '.glb')); top = [o for o in new if o.parent is None]
        for o in top: o.matrix_world = Matrix.Rotation(math.radians(c.get('turn', 14 if c['kind'] == 'wall' else 26)), 4, 'Z') @ o.matrix_world
        portrait(K, c['id'], new); purge(new)

def built(only):
    """the same groups as BUILT in src/decor/layout.js, read from that file so the two cannot drift apart"""
    import re
    K = studio(); src = open(os.path.join(ROOT, 'src/decor/layout.js')).read(); src = src[src.index('const BUILT'):src.index('];', src.index('const BUILT'))]
    G = [(m[1], [(a, int(b) if b else None) for a, b in re.findall(r"\['([^']+)'(?:, (\d+))?\]", m[2])]) for m in re.finditer(r"id: '(\w+)'.*?n: \[(.*)\] \}", src)]
    pool = load(os.path.join(ROOT, 'public/assets/models/apartment.glb')) + load(os.path.join(ROOT, 'public/assets/models/dressing.glb')); clean = lambda s: re.sub(r'[\[\]\.:/]', '', s.replace(' ', '_')); byname = {}
    for o in pool: byname.setdefault(clean(o.name), o)
    stems = {}
    for k, o in byname.items():
        m = re.match(r'^(.*?)_(\d+)$', k)
        if m: stems.setdefault(m[1], []).append((int(m[2]), o))
    for a in stems.values(): a.sort(key=lambda t: t[0])
    for o in pool: o.hide_render = True
    for gid, names in G:
        if only and gid not in only: continue
        tops = [byname.get(clean(n)) if i is None else (stems.get(clean(n), []) + [(0, None)] * 9)[i][1] for n, i in names]; tops = [t for t in tops if t]; obs = []
        if not tops: print('MISSING', gid, flush=True); continue
        for t in tops: obs += [t] + list(t.children_recursive)
        new = []; mp = {}
        for o in meshes(obs): c = o.copy(); c.parent = None; c.matrix_world = Matrix.Rotation(math.radians(28 if gid not in ('mat', 'cushion_a', 'cushion_b') else 12), 4, 'Z') @ o.matrix_world; c.hide_render = False; K.sc.collection.objects.link(c); new.append(c)
        portrait(K, gid, new, 0.52 if gid not in ('mat', 'cushion_a', 'cushion_b') else 1.1); purge(new)

# ------------------------------------------------------------------ the sheet
def fbm(h, w, f, seed, oct=5):
    from numpy.fft import rfft2, irfft2, fftfreq, rfftfreq
    r = np.random.default_rng(seed); n = r.standard_normal((h, w)); fy = fftfreq(h)[:, None] * h / f; fx = rfftfreq(w)[None] * w / f; k = np.hypot(fx * h / w, fy); a = 1 / (1 + k) ** 1.7; a[0, 0] = 0; o = irfft2(rfft2(n) * a, s=(h, w)); return o / o.std()
def img(name, a, srgb=True):
    """through a file: a generated image loses its pixels when its colour space is set"""
    h, w = a.shape[:2]; f = os.path.join(bpy.app.tempdir, name + '.png'); i = bpy.data.images.new(name + '_', w, h); b = np.ones((h, w, 4), np.float32); b[..., :3] = a[::-1] if a.ndim == 3 else a[::-1, :, None]; i.pixels.foreach_set(b.ravel()); i.filepath_raw = f; i.file_format = 'PNG'; i.save(); j = bpy.data.images.load(f); j.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; return j
def sheet(name='sheet', W=16.0, H=9.0, px=1920):
    import build_ui3d as K
    sc = K.sc; pw, ph = 15.1, 8.2; tw, th = 3000, int(3000 * ph / pw); y, x = np.mgrid[0:th, 0:tw].astype(np.float32); u = x / tw; v = y / th; r = np.random.default_rng(4)
    # sensitiser brushed on by hand: ragged ends where the brush left the paper
    streak = fbm(th, tw, 5, 1) * 0.5; hs = np.repeat(np.interp(np.arange(th), np.linspace(0, th, 240), r.standard_normal(240))[:, None], tw, 1); vs = np.repeat(np.interp(np.arange(tw), np.linspace(0, tw, 420), r.standard_normal(420))[None], th, 0)
    ex = np.minimum(u, 1 - u) * pw; ey = np.minimum(v, 1 - v) * ph; cov = np.minimum(ex - 0.24 - 0.075 * hs - 0.02 * streak, ey - 0.22 - 0.055 * vs - 0.02 * streak); coat = np.clip(cov / 0.05 + 0.5, 0, 1); dry = np.clip(1.2 - cov / 0.5, 0, 1) * np.clip(np.sin(y * 0.55 + hs * 3) * 0.5 + fbm(th, tw, 90, 2) * 0.35, 0, 1) * 0.5; coat = np.clip(coat - dry * (cov > 0), 0, 1)
    paper = np.array([0.925, 0.895, 0.815]) * (1 + 0.018 * fbm(th, tw, 12, 3)[..., None] + 0.014 * fbm(th, tw, 500, 5)[..., None])
    m = 0.5 + 0.16 * fbm(th, tw, 3, 6) + 0.07 * fbm(th, tw, 30, 7) + 0.05 * hs * np.clip(1.4 - ey, 0, 1); m = np.clip(m, 0, 1)[..., None]; blue = np.array([0.055, 0.165, 0.345]) * (1 - m) + np.array([0.115, 0.285, 0.485]) * m; blue = blue * (1 + 0.05 * fbm(th, tw, 420, 8)[..., None])
    # washed-out water marks and the faint printed grid
    for _ in range(5):
        cx, cy, R = r.uniform(0.05, 0.95) * pw, r.uniform(0.05, 0.95) * ph, r.uniform(0.25, 0.8); d = np.hypot(u * pw - cx, v * ph - cy) + 0.03 * streak; blue += (np.exp(-((d - R) / 0.022) ** 2) * 0.035 + (d < R) * 0.010)[..., None]
    g = 0.40; lx = np.abs(((u * pw / g) % 1) - 0.5) * g; ly = np.abs(((v * ph / g) % 1) - 0.5) * g; ln = np.maximum(np.clip(1 - lx / 0.0055, 0, 1), np.clip(1 - ly / 0.0055, 0, 1)) * 0.11; big = np.maximum(np.clip(1 - np.abs((((u * pw + g / 2) / (g * 5)) % 1) - 0.5) * g * 5 / 0.008, 0, 1), np.clip(1 - np.abs((((v * ph + g / 2) / (g * 5)) % 1) - 0.5) * g * 5 / 0.008, 0, 1)) * 0.16
    k = np.maximum(ln, big) * np.clip(0.75 + 0.35 * fbm(th, tw, 40, 9), 0.15, 1.2) * (cov > 0.12); blue = blue * (1 - k[..., None]) + np.array([0.80, 0.88, 0.93]) * k[..., None]
    col = paper * (1 - coat[..., None]) + blue * coat[..., None]
    folds = [pw * t for t in (0.25, 0.5, 0.75)]; wear = np.zeros((th, tw))
    for f in folds: wear = np.maximum(wear, np.exp(-(np.abs(u * pw - f + 0.006 * streak) / 0.016) ** 1.3))
    wear = np.maximum(wear, np.exp(-(np.abs(v * ph - ph / 2 + 0.006 * streak) / 0.016) ** 1.3)); wear = wear * np.clip(0.28 + 0.42 * fbm(th, tw, 60, 10), 0, 0.85); col = col * (1 - wear[..., None]) + np.array([0.80, 0.83, 0.82]) * wear[..., None]
    NX, NY = 420, 230; X, Y = np.meshgrid(np.linspace(0, pw, NX), np.linspace(0, ph, NY)); Z = 0.03 + 0.035 * (1 + fbm(NY, NX, 2, 11) * 0.5)
    for i, f in enumerate(folds): Z += (-0.055 if i % 2 else 0.085) * np.exp(-np.abs(X - f) / 0.42)
    Z += 0.05 * np.exp(-np.abs(Y - ph / 2) / 0.4)
    for cx, cy, a, rr in ((0, 0, 0.62, 1.5), (pw, 0, 0.35, 1.1), (pw, ph, 0.8, 1.6), (0, ph, 0.42, 1.2)): d = np.clip(1 - (np.abs(X - cx) + np.abs(Y - cy)) / rr, 0, 1); Z += a * d ** 2; X = X + (d ** 3) * 0.13 * (1 if cx == 0 else -1); Y = Y + (d ** 3) * 0.10 * (1 if cy == 0 else -1)
    V = np.stack([X - pw / 2, Y - ph / 2, np.maximum(Z, 0.012)], -1).reshape(-1, 3); idx = np.arange(NX * NY).reshape(NY, NX); F = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('Sheet'); me.from_pydata(V.tolist(), [], F.tolist()); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); uv = me.uv_layers.new(name='UVMap'); UX, UY = np.meshgrid(np.linspace(0, 1, NX), np.linspace(0, 1, NY)); q = np.stack([UX, UY], -1).reshape(-1, 2)[F.ravel()]; uv.data.foreach_set('uv', q.astype(np.float32).ravel()); o = bpy.data.objects.new('Sheet', me); sc.collection.objects.link(o); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.018
    mt = bpy.data.materials.new('Cyan'); mt.use_nodes = True; N, L = mt.node_tree.nodes, mt.node_tree.links; p = N['Principled BSDF']; p.inputs['Roughness'].default_value = 0.93; p.inputs['Specular IOR Level'].default_value = 0.2; t = N.new('ShaderNodeTexImage'); t.image = img('cyan', np.clip(col, 0, 1)); L.new(t.outputs[0], p.inputs['Base Color'])
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.35; b.inputs['Distance'].default_value = 0.02; t2 = N.new('ShaderNodeTexImage'); t2.image = img('tooth', np.clip(0.5 + 0.1 * fbm(th, tw, 260, 12) + 0.06 * fbm(th, tw, 40, 13), 0, 1), False); L.new(t2.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); o.data.materials.append(mt)
    # the desk
    s = W * 0.9; ts = 2.2 * s / 14; dm = bpy.data.meshes.new('Desk'); dm.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)]); du = dm.uv_layers.new(name='UVMap'); du.data.foreach_set('uv', np.array([0, 0, ts, 0, ts, ts, 0, ts], np.float32)); dk = bpy.data.objects.new('Desk', dm); sc.collection.objects.link(dk)
    wm = bpy.data.materials.new('DeskWood'); wm.use_nodes = True; N, L = wm.node_tree.nodes, wm.node_tree.links; p = N['Principled BSDF']; p.inputs['Roughness'].default_value = 0.55; i = N.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(ROOT, 'assets_src/textures/ui_walnut.jpg')); hs_ = N.new('ShaderNodeHueSaturation'); hs_.inputs['Value'].default_value = 0.42 if name == 'sheet' else 0.30; hs_.inputs['Saturation'].default_value = 1.25; L.new(i.outputs[0], hs_.inputs['Color']); L.new(hs_.outputs[0], p.inputs['Base Color']); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.25; b.inputs['Distance'].default_value = 0.02; L.new(i.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); dm.materials.append(wm)
    # a late sun across the desk, broken by the window's bars
    for l in [l for l in sc.objects if l.type == 'LIGHT']: bpy.data.objects.remove(l)
    def lamp(kind, loc, e, c, size): l = bpy.data.lights.new('l', kind); l.energy = e; l.color = c; setattr(l, 'size' if kind == 'AREA' else 'angle', size); q = bpy.data.objects.new('l', l); sc.collection.objects.link(q); q.location = loc; q.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return q
    lamp('SUN', (-9, 7.5, 8), 2.6, (1, 0.90, 0.74), 0.03); lamp('AREA', (3, -4, 12), 900, (0.86, 0.92, 1.0), 9)
    for k in range(-3, 4):                           # window bars and leaves outside
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-14 + k * 0.4, 12 + k * 3.4, 12)); c = bpy.context.object; c.scale = (12, 0.32, 0.3); c.rotation_euler = (0, 0, 0.86); c.visible_camera = False
    bpy.ops.object.empty_add()
    sc.render.film_transparent = False; sc.cycles.samples = int(os.environ.get('CSPP', 64)); 
    if name == 'desk':                               # the wide view: what a draughtsman leaves lying around his drawing
        new = load(os.path.join(ROOT, 'assets_src/models/stationery_supplies/stationery_supplies.gltf')); lay = {'pencil_used': (9.6, -1.6, 74), 'pencil_new_b': (10.5, -0.6, 81), 'pen_fancy': (-10.1, 1.8, 101), 'eraser': (9.3, 3.2, -24), 'pencil_old': (2.8, 6.0, 7), 'pen_red': (-3.6, -5.9, -5)}
        for o in new:
            k = next((k for k in lay if o.name.endswith(k)), None)
            if o.type != 'MESH' or not k:
                if o.type == 'MESH': o.hide_render = True
                continue
            x_, y_, a_ = lay[k]; o.parent = None; o.matrix_world = Matrix.Identity(4); bpy.context.view_layer.update(); lo, hi = bounds([o]); d_ = hi - lo; o.matrix_world = Matrix.Translation((x_, y_, 0)) @ Matrix.Rotation(math.radians(a_), 4, 'Z') @ Matrix.Scale(17.5, 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)); print('LAY', k, [round(v, 3) for v in d_], flush=True)
    K.snap(name, (0, 0, 30), W, px, w=1, h=H / W)

for a in ARGS:
    k, _, ids = a.partition(':'); {'models': models, 'icons': icons, 'built': built}[k](ids.split(',') if ids else None) if k not in ('sheet', 'desk') else sheet() if k == 'sheet' else sheet('desk', 36.0, 26.0, int(os.environ.get('PX', 4096)))
