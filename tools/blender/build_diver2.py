"""Second half of build_diver.py: what the parts are made of, and the bones.   blender -b --factory-startup --python tools/blender/build_diver2.py [-- quick]"""
import bpy, sys, os, math, time, glob, numpy as np
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WORK = f'{ROOT}/assets_src/diver'; TEX = f'{ROOT}/assets_src/market/tex1k'; OUT = f'{ROOT}/public/assets/models/diver.glb'; ARG = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; T0 = time.time(); say = lambda *a: print('DIVER', round(time.time() - T0), *a, flush=True); QUICK = 'quick' in ARG
bpy.ops.wm.open_mainfile(filepath=f'{WORK}/dressed.blend'); S = bpy.context.scene; P = {o.name.split('.')[0]: o for o in S.objects if o.type == 'MESH'}; say(list(P))
def co(o): a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
S_ = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x) - a) / (b - a), 0, 1))
def islands(o):
    par = list(range(len(o.data.vertices)))
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for e in o.data.edges:
        a, b = f(e.vertices[0]), f(e.vertices[1])
        if a != b: par[a] = b
    G = {}
    for i in range(len(par)): G.setdefault(f(i), []).append(i)
    return list(G.values())
# ---------------------------------------------------------------- what things are made of
class N:
    def __init__(s, m): s.t = m.node_tree; s.n = s.t.nodes; s.l = s.t.links
    def add(s, k, **a):
        x = s.n.new('ShaderNode' + k); ins = a.pop('i', {}); [setattr(x, q, v) for q, v in a.items()]
        for q, v in ins.items(): s.link(v, x.inputs[q])
        return x
    def link(s, v, sock): s.l.new(v, sock) if hasattr(v, 'links') else setattr(sock, 'default_value', v)
    def noise(s, scale, det=6, rough=.6, dist=0): return s.add('TexNoise', i={'Vector': s.co, 'Scale': scale, 'Detail': det, 'Roughness': rough, 'Distortion': dist}).outputs[0]
    def ramp(s, v, a, b): return s.add('MapRange', interpolation_type='SMOOTHSTEP', i={0: v, 1: a, 2: b, 3: 0., 4: 1.}).outputs[0]
    def mul(s, a, b): return s.add('Math', operation='MULTIPLY', i={0: a, 1: b}).outputs[0]
    def big(s, a, b): return s.add('Math', operation='MAXIMUM', i={0: a, 1: b}).outputs[0]
    def mix(s, f, a, b): c = lambda v: (*v, 1.) if isinstance(v, tuple) and len(v) == 3 else v; return s.add('MixRGB', i={0: f, 1: c(a), 2: c(b)}).outputs[0]
    def f(s, k, a, b): return s.add('Mix', i={0: k, 2: a, 3: b}).outputs[0]
    def img(s, file, scale=None, data=True):
        im = bpy.data.images.load(file, check_existing=True); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        return s.add('TexImage', image=im, projection='BOX', projection_blend=.3, i={'Vector': s.add('Mapping', i={0: s.co, 3: (scale,) * 3}).outputs[0]}).outputs[0]
def old(m):                                                                   # the picture it came with: who is brass and who is not
    todo = [l.from_node for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED' for l in n.inputs['Base Color'].links]
    while todo:
        x = todo.pop(0)
        if x.type == 'TEX_IMAGE': return x.outputs[0]
        todo += [l.from_node for i in x.inputs for l in i.links]
def nrm(m):
    x = next((n for n in m.node_tree.nodes if n.type == 'NORMAL_MAP'), None); return x
def setup(kind, m):
    n = N(m); n.co = n.add('TexCoord').outputs['Object']; pic = old(m); hsv = n.add('SeparateColor', mode='HSV', i={0: pic}); hue, sat, val = hsv.outputs; ao = n.add('AmbientOcclusion', samples=12, i={'Distance': .035}).outputs['AO']; dirt = n.ramp(ao, .85, .35); edge = n.ramp(n.add('NewGeometry').outputs['Pointiness'], .515, .56); big, mid, fine = n.noise(7, 8, .65, .6), n.noise(28, 8, .7), n.noise(160, 5, .7); z = n.add('SeparateXYZ', i={0: n.co}).outputs[2]; bump = None
    def copper():
        c = n.mix(n.ramp(big, .32, .72), (.255, .110, .058), (.52, .225, .115)); c = n.mix(n.mul(n.ramp(mid, .50, .72), .65), c, (.10, .050, .036)); c = n.mix(n.mul(edge, .75), c, (.86, .47, .29)); v = n.mul(n.big(n.mul(dirt, .95), n.ramp(n.noise(11, 9, .72, 1.1), .60, .70)), n.ramp(fine, .30, .60)); return n.mix(n.mul(v, .85), c, (.105, .235, .190)), n.f(v, n.f(n.ramp(mid, .3, .75), .26, .50), .82), n.f(v, 1., .15)
    def brass():
        c = n.mix(n.ramp(big, .3, .75), (.50, .285, .085), (.80, .55, .235)); c = n.mix(n.mul(n.ramp(mid, .55, .75), .5), c, (.20, .105, .035)); c = n.mix(n.mul(dirt, .88), c, (.060, .036, .018)); c = n.mix(n.mul(edge, .7), c, (.97, .76, .42)); v = n.mul(n.mul(dirt, n.ramp(n.noise(14, 9, .7, 1), .54, .66)), .8); return n.mix(v, c, (.12, .27, .21)), n.f(n.big(dirt, n.ramp(mid, .5, .8)), .22, .56), n.f(v, n.f(dirt, 1., .7), .2)
    def leather(a=(.095, .040, .018), b=(.235, .110, .050), worn=(.40, .23, .12)): c = n.mix(n.ramp(big, .3, .72), a, b); c = n.mix(n.mul(edge, .6), c, worn); c = n.mix(n.mul(n.ramp(mid, .52, .74), .5), c, a); return n.mix(n.mul(dirt, .8), c, (.018, .010, .006)), n.f(n.ramp(mid, .3, .7), .46, .74), 0.
    def lead(): c = n.mix(n.ramp(big, .3, .7), (.115, .118, .122), (.245, .250, .255)); c = n.mix(n.mul(edge, .8), c, (.52, .53, .54)); c = n.mix(n.mul(n.ramp(mid, .56, .72), .6), c, (.34, .345, .34)); return n.mix(n.mul(dirt, .85), c, (.030, .028, .026)), n.f(n.ramp(mid, .3, .7), .44, .70), n.f(dirt, .85, .4)
    def both(k, A, B_): return n.mix(k, A[0], B_[0]), n.f(k, A[1], B_[1]), n.f(k, A[2], B_[2])
    orange = n.mul(n.ramp(sat, .35, .55), n.mul(n.ramp(hue, .045, .065), n.ramp(hue, .20, .16)))
    if kind in ('HELMET', 'NECK'): r = copper() if kind == 'HELMET' else both(orange, copper(), brass())
    elif kind == 'METAL': r = brass()
    elif kind == 'WEIGHT': r = both(n.mul(n.ramp(val, .62, .80), n.ramp(sat, .25, .12)), lead(), brass())
    elif kind == 'STRAPS': r = both(n.mul(n.ramp(val, .55, .7), n.ramp(sat, .3, .15)), leather(), brass())
    elif kind == 'BOOTS': r = both(orange, both(n.mul(n.ramp(sat, .16, .08), n.ramp(z, .040, .034)), leather((.040, .022, .014), (.120, .066, .038)), lead()), brass())
    elif kind == 'HANDS': r = leather((.016, .017, .018), (.050, .052, .053), (.105, .108, .108))
    elif kind == 'BODY':
        w = n.img(f'{TEX}/rough_linen/diff.jpg', 2.6, False) if os.path.exists(f'{TEX}/rough_linen/diff.jpg') else n.img(sorted(glob.glob(f'{TEX}/rough_linen/*diff*') + glob.glob(f'{TEX}/rough_linen/*col*'))[0], 2.6, False); g = n.add('RGBToBW', i={0: w}).outputs[0]
        c = n.mix(n.ramp(big, .30, .72), (.300, .205, .118), (.520, .395, .255)); c = n.add('MixRGB', blend_type='MULTIPLY', i={0: .85, 1: c, 2: n.add('MixRGB', i={0: n.ramp(g, .12, .62), 1: (.55, .52, .48, 1), 2: (1.18, 1.16, 1.12, 1)}).outputs[0]}).outputs[0]
        salt = n.mul(n.ramp(n.noise(5.5, 9, .7, 1.4), .56, .66), n.ramp(fine, .3, .7)); c = n.mix(n.mul(salt, .40), c, (.66, .60, .50)); wet = n.big(n.ramp(n.add('Math', operation='ADD', i={0: z, 1: n.mul(mid, .22)}).outputs[0], .46, .24), n.mul(n.ramp(n.noise(4.2, 5, .6, .5), .60, .68), .7)); c = n.mix(n.mul(wet, .62), c, (.110, .074, .043)); rust = n.mul(n.ramp(n.noise(9, 8, .75, .8), .66, .74), .6); c = n.mix(rust, c, (.200, .085, .030)); c = n.mix(n.mul(dirt, .70), c, (.050, .032, .020)); r = (c, n.f(wet, .93, .55), 0.); bump = n.add('Bump', i={'Strength': .55, 'Distance': .0016, 'Height': g}).outputs[0]
    return r, bump
def bake(kind, objs, size):
    m = objs[0].data.materials[0]; m = m.copy(); m.name = kind
    for o in objs: o.data.materials.clear(); o.data.materials.append(m)
    n = N(m); (c, ro, me), bump = setup(kind, m); out = next(x for x in n.n if x.type == 'OUTPUT_MATERIAL'); em = n.add('Emission'); res = {}
    orm = n.add('CombineColor', i={0: 1., 1: ro, 2: me}).outputs[0]
    for o in S.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    for tag, src in (('base', c), ('orm', orm)) + ((('nor', bump),) if bump else ()):
        im = bpy.data.images.new(f'diver_{kind}_{tag}', size, size, alpha=False, float_buffer=False); im.colorspace_settings.name = 'sRGB' if tag == 'base' else 'Non-Color'; t = n.add('TexImage', image=im); n.n.active = t; S.render.bake.margin = 10
        if tag == 'nor':
            nm = nrm(m); b_ = n.add('BsdfDiffuse', i={'Normal': bump}); [n.link(nm.outputs[0], src.node.inputs['Normal'])] if nm else None; n.link(b_.outputs[0], out.inputs[0]); S.cycles.samples = 4; bpy.ops.object.bake(type='NORMAL', use_clear=True)
        else: n.link(src, em.inputs[0]); n.link(em.outputs[0], out.inputs[0]); S.cycles.samples = 4 if QUICK else 12; bpy.ops.object.bake(type='EMIT', use_clear=True)
        im.filepath_raw = f'{WORK}/{kind}_{tag}.png'; im.file_format = 'PNG'; im.save(); res[tag] = im
    # and now it wears what was baked
    f = bpy.data.materials.new('D_' + kind); f.use_nodes = True; q = N(f); bs = f.node_tree.nodes['Principled BSDF']; q.link(q.add('TexImage', image=res['base']).outputs[0], bs.inputs['Base Color']); sp = q.add('SeparateColor', i={0: q.add('TexImage', image=res['orm']).outputs[0]}); q.link(sp.outputs[1], bs.inputs['Roughness']); q.link(sp.outputs[2], bs.inputs['Metallic'])
    ni = res.get('nor') or (nrm(m) and next((l.from_node.image for l in nrm(m).inputs['Color'].links), None))
    if ni: ni.colorspace_settings.name = 'Non-Color'; q.link(q.add('NormalMap', i={'Color': q.add('TexImage', image=ni).outputs[0]}).outputs[0], bs.inputs['Normal'])
    for o in objs: o.data.materials.clear(); o.data.materials.append(f)
    say('baked', kind)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; k = .5 if QUICK else 1; Z = lambda x: int(x * k)
bake('HELMET', [P['HELMET']], Z(1024)); bake('METAL', [P['METAL'], P['FACE']], Z(1024)); bake('NECK', [P['METAL_Neck']], Z(1024)); bake('WEIGHT', [P['WEIGHT']], Z(1024)); bake('STRAPS', [P['STRAPS']], Z(1024)); bake('BOOTS', [P['BOOTS']], Z(1024)); bake('HANDS', [P['HANDS']], Z(1024)); bake('BODY', [P['BODY']], Z(2048))
def plain(name, col, ro, me=0, a=1):
    m = bpy.data.materials.new('D_' + name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = ro; b.inputs['Metallic'].default_value = me
    if a < 1: b.inputs['Alpha'].default_value = a; m.surface_render_method = 'BLENDED'
    return m
rub = plain('RUBBER', (.020, .019, .019), .52); gl = plain('GLASS', (.55, .70, .68), .06, 0, .2)
for k_, m in (('RUBBER', rub), ('HOSE', rub), ('GLASS', gl), ('PANE', gl)): P[k_].data.materials.clear(); P[k_].data.materials.append(m)
# ---------------------------------------------------------------- bones: (x his left, y up, z ahead) in metres
J = {'pelvis': (None, (0, .655, 0)), 'chest': ('pelvis', (0, .83, 0)), 'neck': ('chest', (0, 1.207, 0)), 'head': ('neck', (0, 1.215, 0)), 'visor': ('head', (-.093, 1.386, .176))}
for g, s in ((1, 'L'), (-1, 'R')):
    J.update({'arm' + s: ('chest', (.185 * g, 1.075, -.012)), 'fore' + s: ('arm' + s, (.268 * g, .865, -.012)), 'hand' + s: ('fore' + s, (.262 * g, .700, .040)), 'thigh' + s: ('pelvis', (.088 * g, .655, -.005)), 'calf' + s: ('thigh' + s, (.103 * g, .375, .002)), 'foot' + s: ('calf' + s, (.112 * g, .125, -.018))})
cy = -.131; hose = co(P['HOSE']); way = [(.88, -.075)]                         # the hoses are one rope of ten links
line = []; 
for zc in np.arange(.86, .02, -.02): q = hose[np.abs(hose[:, 2] - zc) < .012]; line.append((float(q[:, 1].mean()), zc))
for yc in np.arange(line[-1][0] + .02, hose[:, 1].max() - .01, .02): q = hose[(np.abs(hose[:, 1] - yc) < .012) & (hose[:, 2] < .2)]; line.append((yc, float(q[:, 2].mean())))
line = np.array(line); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; H = 10; at = [np.array([np.interp(t, d, line[:, 0]), np.interp(t, d, line[:, 1])]) for t in np.linspace(0, d[-1], H + 1)]; say('hose', round(float(d[-1]), 2), 'm')
for i in range(H): J[f'h{i}'] = ('chest' if i == 0 else f'h{i - 1}', (0, float(at[i][1]), float(-(at[i][0] - cy))))
bl = lambda p: Vector((p[0], cy - p[2], p[1])); up = Vector((0, .04, 0))
def rig(name, seg):
    A = bpy.data.objects.new(name, bpy.data.armatures.new(name)); S.collection.objects.link(A); bpy.context.view_layer.objects.active = A; bpy.ops.object.mode_set(mode='EDIT')
    for k_, (p, x) in J.items():
        if seg and k_ not in seg: continue
        b = A.data.edit_bones.new(k_); b.head = bl(x); b.tail = bl(seg[k_]) if seg else b.head + up; b.roll = 0
        if p and p in A.data.edit_bones: b.parent = A.data.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT'); return A
ends = {'pelvis': (0, .80, 0), 'chest': (0, 1.16, 0)}
for g, s in ((1, 'L'), (-1, 'R')): ends.update({'arm' + s: J['fore' + s][1], 'fore' + s: J['hand' + s][1], 'thigh' + s: J['calf' + s][1], 'calf' + s: J['foot' + s][1], 'foot' + s: (.112 * g, .09, .10)})
T = rig('heat', ends); b = P['BODY']
for o in S.objects: o.select_set(o in (b, T))
b.vertex_groups.clear(); bpy.context.view_layer.objects.active = T; bpy.ops.object.parent_set(type='ARMATURE_AUTO'); names = [g.name for g in b.vertex_groups]; W = np.zeros((len(b.data.vertices), len(names)))
for v in b.data.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
miss = W.sum(1) < 1e-3; say('heat missed', int(miss.sum()), 'of', len(W)); bc = co(b); kd = KDTree(len(bc)); [kd.insert(q, i) for i, q in enumerate(bc) if not miss[i]]; kd.balance()
for i in np.where(miss)[0]: W[i] = W[kd.find(bc[i])[1]]
E_ = np.array([e.vertices[:] for e in b.data.edges]); deg = np.bincount(E_.ravel(), minlength=len(W))[:, None]
for _ in range(14): A_ = np.zeros_like(W); np.add.at(A_, E_[:, 0], W[E_[:, 1]]); np.add.at(A_, E_[:, 1], W[E_[:, 0]]); W = .5 * W + .5 * A_ / np.maximum(deg, 1)
for i, (x, y, z_) in enumerate(bc):                                             # what sits under the collar does not leave it
    k_ = float(S_(z_, 1.09, 1.14) * (1 - S_(abs(x), .13, .19))); W[i] *= 1 - k_; W[i, names.index('chest')] += k_
W /= W.sum(1, keepdims=True); b.parent = None; b.modifiers.clear(); bpy.data.objects.remove(T); A = rig('Diver', None); IX = list(J)
def skin(o, w):                                                               # w: rows of {bone: weight}
    o.vertex_groups.clear(); G = {k_: o.vertex_groups.new(name=k_) for k_ in IX}
    for i, r in enumerate(w):
        t = sorted(r.items(), key=lambda q: -q[1])[:4]; s_ = sum(q[1] for q in t)
        for k_, v in t:
            if v / s_ > .01: G[k_].add([i], v / s_, 'REPLACE')
    m = o.modifiers.new('a', 'ARMATURE'); m.object = A; o.parent = A
row = lambda i: {names[j]: float(W[i, j]) for j in np.argsort(-W[i])[:4] if W[i, j] > .005}
skin(b, [row(i) for i in range(len(W))])
for k_, b_ in (('HELMET', 'head'), ('GLASS', 'head'), ('METAL', 'head'), ('FACE', 'visor'), ('PANE', 'visor'), ('METAL_Neck', 'chest')): skin(P[k_], [{b_: 1}] * len(P[k_].data.vertices))
c = co(P['RUBBER']); skin(P['RUBBER'], [{'chest': 1} if z_ > 1.0 else {('foreL' if x > 0 else 'foreR'): 1} for x, y, z_ in c])
c = co(P['HANDS']); skin(P['HANDS'], [{('handL' if x > 0 else 'handR'): float(S_(z_, .715, .680)) + 1e-3, ('foreL' if x > 0 else 'foreR'): float(S_(z_, .680, .715)) + 1e-3} for x, y, z_ in c])
c = co(P['BOOTS']); skin(P['BOOTS'], [{'foot' + ('L' if x > 0 else 'R'): 1 - .8 * float(S_(z_, .115, .165)), 'calf' + ('L' if x > 0 else 'R'): .8 * float(S_(z_, .115, .165)) + 1e-3} for x, y, z_ in c])
for k_ in ('WEIGHT', 'STRAPS'):
    c = co(P[k_]); w = [None] * len(c)
    for I in islands(P[k_]):
        if k_ == 'WEIGHT' or len(I) < 300:
            q = c[I].mean(0); r = {}
            for _, j, dd in kd.find_n(q, 12):
                for n_, v in row(j).items(): r[n_] = r.get(n_, 0) + v
            for i in I: w[i] = r
        else:
            for i in I: w[i] = {'chest': 1} if c[i][2] > 1.0 else row(kd.find(c[i])[1])
    skin(P[k_], w)
w = []
for x, y, z_ in hose:
    if z_ > .87 and y < cy + .13: k_ = float(S_(z_, .93, 1.19)); w.append({'head': k_ + 1e-3, 'chest': 1 - k_ + 1e-3}); continue
    i = int(np.argmin((line[:, 0] - y) ** 2 + (line[:, 1] - z_) ** 2)); t = d[i] / d[-1] * H - .5; a_ = int(np.clip(math.floor(t), 0, H - 1)); f_ = float(np.clip(t - a_, 0, 1)); w.append({f'h{a_}': 1 - f_ + 1e-3, f'h{min(H - 1, a_ + 1)}': f_ + 1e-3})
skin(P['HOSE'], w)
for o in S.objects:                                                            # facing us, standing on nothing
    if o.type == 'MESH' and o.name not in ('x',): pass
A.location = (0, -cy, 0); [setattr(P[k_], 'name', k_) for k_ in P]; bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/diver.blend')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=False, export_animations=False, export_image_format='WEBP', export_image_quality=86, export_yup=True, export_skins=True, export_tangents=False, export_all_influences=False, export_def_bones=False, export_rest_position_armature=True); say('WROTE', os.path.getsize(OUT) // 1024, 'KB')
