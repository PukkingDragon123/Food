"""Anubis, part two: coat, linen, gold, bones.   blender -b --factory-startup --python tools/blender/build_anubis2.py -- fur | gear   (both at once), then -- join
The coat is combed: noise is smeared along the way the hair lies (from the nose back, down the neck, down the limbs), which gives strands, tufts and a parting."""
import bpy, sys, os, json, time, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakery import *; from mathutils.kdtree import KDTree
WORK = f'{ROOT}/assets_src/anubis'; T0 = time.time(); say = lambda *a: print('PAINT', round(time.time() - T0), *a, flush=True); DO = next((a for a in ('fur', 'gear', 'join') if a in sys.argv), 'join'); Q = 'quick' in sys.argv; V = np.array
GJ = json.load(open(f'{WORK}/gear.json')); J = {k: tuple(p) for k, p in GJ['J'].items()}; GEAR = GJ['G']; Z = np.load(f'{WORK}/w.npz'); B0 = [str(k) for k in Z['names']]; TN = [f'tail{i}' for i in range(7)]; NAMES = B0 + ['jaw', 'earL', 'earR'] + TN; IX = {k: i for i, k in enumerate(NAMES)}
ATT = lambda o, name, a: (o.data.attributes.new(name, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.asarray(a, f32).ravel()))
def smooth_w(o, W, n):
    E = np.array([e.vertices[:] for e in o.data.edges]); d = np.bincount(E.ravel(), minlength=len(W))[:, None]
    for _ in range(n): A = np.zeros_like(W); np.add.at(A, E[:, 0], W[E[:, 1]]); np.add.at(A, E[:, 1], W[E[:, 0]]); W = .5 * W + .5 * A / np.maximum(d, 1)
    return W
def near(src, Wsrc, v, k=8):
    kd = KDTree(len(src)); [kd.insert(Vector(p), i) for i, p in enumerate(src)]; kd.balance(); out_ = np.zeros((len(v), Wsrc.shape[1]))
    for i, p in enumerate(v):
        for _, j, d in kd.find_n(Vector(p), k): out_[i] += Wsrc[j] / (d + .004)
    return out_ / out_.sum(1, keepdims=True)
def unwrap(objs, ang=66, margin=.003):
    for o in bpy.context.scene.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs: l = o.data.uv_layers.get('UV') or o.data.uv_layers.new(name='UV'); o.data.uv_layers.active = l; l.active_render = True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(ang), island_margin=margin, area_weight=.3); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=margin); bpy.ops.object.mode_set(mode='OBJECT')
if DO != 'join': bpy.ops.wm.open_mainfile(filepath=f'{WORK}/a1.blend'); S = bpy.context.scene; ob = bpy.data.objects
# ================================================================ the coat
if DO == 'fur':
    BODY, HEAD, TAIL = ob['BODY'], ob['HEAD'], ob['TAIL']; bv0 = co(BODY); Wb = np.pad(Z['W'], ((0, 0), (0, len(NAMES) - len(B0)))); mod(BODY, 'DECIMATE', ratio=.42); v = co(BODY); W = near(bv0, Wb, v, 4); import bmesh; bm = bmesh.new(); bm.from_mesh(BODY.data); bm.verts.ensure_lookup_table(); gone = (v[:, 2] > .665) & (v[:, 2] < .985) & (W[:, [IX[k] for k in B0 if k[:-1] in ('pelvis', 'chest', 'thigh', 'calf') or k in ('pelvis', 'chest')]].sum(1) > .6); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(gone)[0]], context='VERTS'); bm.to_mesh(BODY.data); bm.free(); v = v[~gone]; W = W[~gone]; ax = np.zeros_like(v)
    for k in B0:
        b = k[:-1]; e = {'arm': 'fore', 'fore': 'hand', 'hand': 'f10', 'thigh': 'calf', 'calf': 'foot'}.get(b); d = V(J[e + k[-1]]) - V(J[k]) if e else V((0, -1, -.25)) if b == 'foot' else V((0, 0, -1.)); ax += W[:, IX[k]:IX[k] + 1] * d / np.linalg.norm(d)
    ax += .30 * np.stack([np.sin(v[:, 2] * 31 + v[:, 1] * 20), np.sin(v[:, 2] * 23 + v[:, 0] * 25), 0 * v[:, 0]], 1); ATT(BODY, 'flow', ax); skin(BODY, W, NAMES)
    h = co(HEAD); Wh = np.zeros((len(h), len(NAMES))); zm = 1.554 + .23 * (h[:, 1] + .134); y = h[:, 1]; lower = np.where(y < -.128, (h[:, 2] < zm + .0005).astype(float), S_(zm - .004 - h[:, 2], -.006, .022) * (1 - S_(y, -.100, -.035))); ear = {g: S_(h[:, 2], 1.655, 1.715) * (h[:, 0] * g > .028) for g in (1, -1)}
    hd = S_(h[:, 2], 1.475, 1.570); ne = np.maximum(S_(h[:, 2], 1.375, 1.445), hd); Wh[:, IX['chest']] = 1 - ne; Wh[:, IX['neck']] = ne - hd; Wh[:, IX['head']] = hd * (1 - lower) * (1 - ear[1] - ear[-1]); Wh[:, IX['jaw']] = lower * hd + lower * (1 - hd) * 0; Wh[:, IX['earL']] = ear[1]; Wh[:, IX['earR']] = ear[-1]; Wh /= Wh.sum(1, keepdims=True); soft = smooth_w(HEAD, Wh, 3); k_ = (y > -.125)[:, None]; Wh = np.where(k_, soft, Wh); skin(HEAD, Wh, NAMES); np.savez(f'{WORK}/head_w.npz', W=Wh)
    fl = np.stack([h[:, 0] * 2.2, np.full(len(h), 1.), -.35 - 0 * y], 1); dn = np.stack([0 * y, .10 + 0 * y, -1. + 0 * y], 1); t = (1 - S_(h[:, 2], 1.50, 1.60))[:, None] * S_(y, -.11, -.02)[:, None]; fl = fl * (1 - t) + dn * t; e_ = (ear[1] + ear[-1])[:, None]; fl = fl * (1 - e_) + np.stack([h[:, 0] * .8, -.25 + 0 * y, 1. + 0 * y], 1) * e_; ATT(HEAD, 'flow', fl)
    tv = co(TAIL); tp = V([J[k] for k in TN] + [tv[-1]]); d_ = np.linalg.norm(tv[:, None] - tp[None], axis=2); i_ = np.clip(d_.argmin(1), 0, 6); ATT(TAIL, 'flow', tp[i_ + 1] - tp[i_]); seg = np.linalg.norm(tp[1:] - tp[:-1], axis=1); cum = np.r_[0, np.cumsum(seg)]; s_ = np.array([max(((cum[i] + np.clip((p - tp[i]) @ (tp[i + 1] - tp[i]) / seg[i] ** 2, 0, 1) * seg[i], -np.linalg.norm(p - tp[i] - np.clip((p - tp[i]) @ (tp[i + 1] - tp[i]) / seg[i] ** 2, 0, 1) * (tp[i + 1] - tp[i]))) for i in range(7)), key=lambda q_: q_[1])[0] for p in tv]); Wt = np.zeros((len(tv), len(NAMES)))
    for i in range(7): c0, c1 = cum[i], cum[i + 1]; up = S_(s_, c0 - .03, c0 + .03) if i else np.ones(len(tv)); dn_ = S_(s_, c1 - .03, c1 + .03) if i < 6 else 0; Wt[:, IX[TN[i]]] = np.maximum(0, up - dn_)
    Wt[:, IX['pelvis']] = 1 - S_(s_, -.01, .03); Wt /= Wt.sum(1, keepdims=True); skin(TAIL, Wt, NAMES); src = HEAD.data.uv_layers[0].name; say('uv of old', src)
    def go(objs, name, size, size_out):
        unwrap(objs, 60); im = bpy.data.images.new('b', size, size, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; S.render.engine = 'CYCLES'; S.render.bake.margin = 6; mats = []; R = {}
        for o in objs: m = bpy.data.materials.new('b_' + o.name); m.use_nodes = True; o.data.materials.clear(); o.data.materials.append(m); mats.append((o, m))
        old_img = bpy.data.images.load(f'{WORK}/old_base.png') if os.path.exists(f'{WORK}/old_base.png') else None
        for kind in ('pos', 'nor', 'flow', 'ao') + (('src',) if old_img and name == 'HEAD' else ()):
            for o, m in mats:
                n = N(m); n.n.clear(); ou = n.add('OutputMaterial'); x = n.add('NewGeometry').outputs['Position'] if kind == 'pos' else n.add('NewGeometry').outputs['Normal'] if kind == 'nor' else n.add('Attribute', attribute_name='flow').outputs['Vector'] if kind == 'flow' else n.add('AmbientOcclusion', samples=8, i={'Distance': .05}).outputs['AO'] if kind == 'ao' else n.add('TexImage', image=old_img, i={'Vector': n.add('UVMap', uv_map=src if o is HEAD else 'UV').outputs[0]}).outputs[0]
                n.link(n.add('Emission', i={0: x}).outputs[0], ou.inputs[0]); t_ = n.add('TexImage', image=im); n.n.active = t_
            S.cycles.samples = 24 if kind == 'ao' else 1; [o.select_set(o in objs) for o in S.objects]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.bake(type='EMIT', use_clear=True); a = np.empty(size * size * 4, f32); im.pixels.foreach_get(a); R[kind] = a.reshape(size, size, 4).copy()
        say('mapped', name); np.savez(f'{WORK}/{name}_maps.npz', **{k: x[..., :3] for k, x in R.items()}, a=R['pos'][..., 3]); os.system(f'python3 {ROOT}/tools/make_anubis.py coat {name} {size_out}')
        # its relief, as a normal map
        hi = bpy.data.images.load(f'{WORK}/{name}_h.png'); hi.colorspace_settings.name = 'Non-Color'; no = bpy.data.images.new(f'{name}_nor', size_out, size_out, alpha=False); no.colorspace_settings.name = 'Non-Color'
        for o, m in mats: n = N(m); n.n.clear(); ou = n.add('OutputMaterial'); b = n.add('Bump', i={'Strength': .85, 'Distance': .0014 if name == 'HEAD' else .0016, 'Height': n.add('TexImage', image=hi, i={'Vector': n.add('UVMap', uv_map='UV').outputs[0]}).outputs[0]}); n.link(n.add('BsdfDiffuse', i={'Normal': b.outputs[0]}).outputs[0], ou.inputs[0]); t_ = n.add('TexImage', image=no); n.n.active = t_
        S.cycles.samples = 3; bpy.ops.object.bake(type='NORMAL', use_clear=True); no.filepath_raw = f'{WORK}/{name}_nor.png'; no.file_format = 'PNG'; no.save()
        for o in objs:
            o.data.materials.clear(); o.data.materials.append(bpy.data.materials.get(name) or bpy.data.materials.new(name)); [o.data.uv_layers.remove(o.data.uv_layers[k]) for k in [l.name for l in o.data.uv_layers] if k != 'UV']; [o.data.attributes.remove(o.data.attributes[k]) for k in ('flow',) if k in o.data.attributes]
        say('coat', name)
    go([HEAD], 'HEAD', 1024 if Q else 2048, 1024 if Q else 2048); go([BODY, TAIL], 'BODY', 1024 if Q else 2048, 1024 if Q else 2048); keep = {HEAD, BODY, TAIL}; [bpy.data.objects.remove(o) for o in list(S.objects) if o not in keep]; bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/fur.blend')
# ================================================================ what he wears
def beads(n):                                                                    # glazed beads: lapis, turquoise, red stone, gold, one row after another
    uv = n.add('SeparateXYZ', i={0: n.add('UVMap', uv_map='k').outputs[0]}).outputs; op = lambda o, a, b=0.: n.add('Math', operation=o, i={0: a, 1: b}).outputs[0]; row = op('FLOOR', uv[1]); gold = op('MAXIMUM', op('COMPARE', op('MODULO', row, 3.), 2.), op('GREATER_THAN', row, 8.5)); cnt = 190.; x = op('ADD', op('MULTIPLY', uv[0], cnt), op('MULTIPLY', op('MODULO', row, 2.), .5)); fx = op('FRACT', x); gap = op('ABSOLUTE', op('SUBTRACT', fx, .5)); hole = n.ramp(gap, .405, .485); fy = op('ABSOLUTE', op('SUBTRACT', op('FRACT', uv[1]), .5)); end = n.ramp(fy, .40, .49); who = n.add('TexWhiteNoise', noise_dimensions='2D', i={'Vector': n.add('CombineXYZ', i={0: op('FLOOR', x), 1: row}).outputs[0]}).outputs[0]
    three = op('MODULO', op('FLOOR', op('DIVIDE', op('FLOOR', x), 5.)), 3.); a = (.020, .055, .250); b = (.045, .300, .290); r = (.330, .050, .022); c = n.mix(op('COMPARE', op('MODULO', row, 3.), 1.), n.mix(op('GREATER_THAN', three, .5), a, n.mix(op('GREATER_THAN', three, 1.5), b, r)), n.mix(op('GREATER_THAN', op('MODULO', op('FLOOR', x), 4.), 2.5), b, a)); c = n.times(c, who, .45, 1.45, .0, 1., 1.); c = n.mix(n.mul(n.ramp(who, .90, .93), .7), c, (.38, .36, .28)); c = n.mix(n.mul(n.edge, .35), c, (.35, .42, .45)); g, gr, gm, _ = metal(n, (.50, .285, .070), (.80, .52, .17), (.20, .095, .025), (.95, .74, .36)); c = n.mix(gold, c, g); d = n.big(n.big(hole, end), n.mul(n.dirt, .8)); c = n.mix(n.mul(d, n.f(gold, .9, .34)), c, n.mix(gold, (.018, .012, .008), (.10, .045, .012)))
    h = n.add('Math', operation='SUBTRACT', i={0: 1., 1: n.big(n.ramp(gap, .25, .5), n.ramp(fy, .25, .5))}).outputs[0]; return c, n.f(gold, n.f(who, .40, .66), .46), n.mul(gold, .92), n.bump(n.sum(h, n.mul(n.mid, .18)), .0016, .9)
def gold(n, sunk=None):                                                          # beaten flat with a small hammer, worn for a long time
    v = n.add('TexVoronoi', feature='SMOOTH_F1', i={'Vector': n.co, 'Scale': 150., 'Smoothness': .35}).outputs[0]; c, r, m, _ = metal(n, (.52, .300, .075), (.82, .54, .185), (.215, .100, .028), (.98, .78, .40), (.36, .62)); c = n.mix(n.mul(n.ramp(n.noise(18, 8, .72, 1.1), .55, .70), .5), c, (.29, .145, .040)); return c, r, m, n.bump(n.sum(v, n.mul(n.fine, .25)), .0016, .7)
def inlay(n, two=True):                                                          # stones set between thin gold walls
    p = n.add('SeparateXYZ', i={0: n.add('TexCoord').outputs['Object']}).outputs; op = lambda o, a, b=0.: n.add('Math', operation=o, i={0: a, 1: b}).outputs[0]; uv = n.add('SeparateXYZ', i={0: n.add('UVMap', uv_map='k').outputs[0]}).outputs; x = op('MULTIPLY', uv[0], uv[2] if False else 1.); i_ = op('FLOOR', x); g = n.ramp(op('ABSOLUTE', op('SUBTRACT', op('FRACT', x), .5)), .36, .43); t = op('MODULO', i_, 3.); c = n.mix(op('GREATER_THAN', t, .5), (.010, .028, .125), n.mix(op('GREATER_THAN', t, 1.5), (.022, .165, .150), (.215, .026, .010))); c = n.times(c, n.noise(60, 6, .7), .5, 1.4); c = n.mix(n.mul(n.edge, .10), c, (.25, .30, .30)); a, r, m, _ = gold(n); c = n.mix(g, c, a); c = n.mix(n.mul(n.dirt, .75), c, (.02, .014, .008)); return c, n.f(g, .50, .46), n.mul(g, .92), n.bump(n.sum(g, n.mul(n.mid, .2)), .0012, .8)
def setup(mat):
    k = mat.name[2:]; n = M(mat); n.add('OutputMaterial') if not any(x.type == 'OUTPUT_MATERIAL' for x in n.n) else None
    if k in ('linen', 'stripe'):
        g = n.photo('rough_linen', 10); c, r, m, b = cloth(n, (.520, .440, .310), (.745, .670, .520), 'rough_linen', 10, .74, 1.10, (.170, .115, .065), .62, .0008); dust = n.mul(n.ramp(n.sum(n.z, n.mul(n.mid, .14)), .70, .58), .45); c = n.mix(dust, c, (.520, .360, .190)) if k == 'linen' else c                                   # sand in the hem
        if k == 'linen': he = n.mul(n.ramp(n.z, .5665, .5655), n.ramp(n.z, .5545, .5555)); c = n.mix(n.mul(he, .88), c, (.014, .034, .110))
        else: zz = n.add('Math', operation='FRACT', i={0: n.mul(n.z, 27.)}).outputs[0]; st = n.ramp(n.add('Math', operation='ABSOLUTE', i={0: n.add('Math', operation='SUBTRACT', i={0: zz, 1: .5}).outputs[0]}).outputs[0], .30, .28); c = n.mix(n.mul(st, .90), c, n.times(n.mix(n.ramp(n.mid, .3, .7), (.010, .026, .088), (.026, .056, .150)), g, .55, 1.2)); th = n.add('Math', operation='FRACT', i={0: n.mul(n.z, 27.)}).outputs[0]
        return c, .93, 0., b
    if k == 'beads': return beads(n)
    if k == 'drops': c = n.mix(n.ramp(n.big_, .46, .54), (.024, .065, .270), (.050, .300, .285)); c = n.times(c, n.mid, .55, 1.35); c = n.mix(n.mul(n.edge, .4), c, (.35, .42, .45)); return n.mix(n.mul(n.dirt, .8), c, (.016, .012, .010)), .48, 0., n.bump(n.fine, .0004)
    if k == 'inlay': return inlay(n)
    if k == 'inlaid': s = n.ramp(n.add('VectorMath', operation='LENGTH', i={0: n.add('VectorMath', operation='MULTIPLY', i={0: n.add('VectorMath', operation='SUBTRACT', i={0: n.add('TexCoord').outputs['Object'], 1: (0, 0, 1.013)}).outputs[0], 1: (33., 0., 29.5)}).outputs[0]}).outputs['Value'], .74, .71); a, r, m, b = gold(n); c = n.times(n.mix(n.ramp(n.noise(40, 6, .7, 1.5), .4, .62), (.016, .045, .215), (.045, .110, .360)), n.mid, .7, 1.25); c = n.mix(n.mul(n.ramp(n.noise(90, 3), .66, .70), .9), c, (.62, .42, .13)); return n.mix(s, a, c), n.f(s, r, .46), n.f(s, m, 0.), b
    if k == 'tooth': c = n.mix(n.ramp(n.mid, .3, .7), (.66, .58, .42), (.82, .77, .63)); return n.mix(n.mul(n.dirt, .7), c, (.30, .16, .09)), .55, 0., None
    if k == 'gum': c = n.mix(n.ramp(n.mid, .3, .7), (.110, .030, .028), (.240, .075, .066)); return c, .72, 0., n.bump(n.fine, .0005)
    if k == 'tongue': c = n.mix(n.ramp(n.mid, .3, .7), (.400, .120, .110), (.540, .200, .175)); return c, .78, 0., n.bump(n.fine, .0008)
    return gold(n)
if DO == 'gear':
    for k, r_ in (('TEETH1', .22), ('TEETH2', .20), ('GUM1', .5), ('GUM2', .5), ('COLLAR', .50), ('BELT', .5), ('BELT2', .25)): mod(ob[k], 'DECIMATE', ratio=r_)
    for k, m_ in dict(TEETH1='tooth', TEETH2='tooth', GUM1='gum', GUM2='gum', TONGUE='tongue').items(): ob[k].data.materials.clear(); ob[k].data.materials.append(bpy.data.materials.get('T_' + m_) or bpy.data.materials.new('T_' + m_))
    G = [ob[k] for k in ['KILT'] + GEAR + ['TEETH1', 'TEETH2', 'GUM1', 'GUM2', 'TONGUE']]; Wb = np.pad(Z['W'], ((0, 0), (0, len(NAMES) - len(B0)))); bv = co(ob['BODY'])
    for o in G:
        v = co(o); W = np.zeros((len(v), len(NAMES))); nm = o.name; one = lambda k: W.__setitem__((slice(None), IX[k]), 1.)
        if nm in ('KILT', 'APRON', 'APRON2'): t = np.clip((1.018 - v[:, 2]) / .473, 0, 1); k_ = S_(t, .03, .62) * (.93 - .20 * S_(v[:, 1], .0, .10)); l = S_(v[:, 0], -.055, .055); W[:, IX['pelvis']] = 1 - k_; W[:, IX['thighL']] = k_ * l; W[:, IX['thighR']] = k_ * (1 - l)
        elif nm[:4] in ('BELT', 'PLAQ'): one('pelvis')
        elif nm in ('COLLAR', 'DROPS'): k_ = .30 * S_(np.abs(v[:, 0]), .095, .175); W[:, IX['chest']] = 1 - k_; W[:, IX['armL']] = k_ * (v[:, 0] > 0); W[:, IX['armR']] = k_ * (v[:, 0] <= 0)
        elif nm == 'SASH': W = near(bv, Wb, v, 8); a = [IX[k] for k in B0 if k[:-1] in ('arm', 'fore', 'hand') or k[0] == 'f' and k[1].isdigit()]; s_ = W[:, a].sum(1); W[:, a] *= .5; W[:, IX['chest']] += s_ * .5; W = smooth_w(o, W, 8)
        elif nm[:3] == 'ARM' or nm[:4] == 'CUFF' or nm[:3] == 'ANK': one({'ARM': 'arm', 'CUF': 'fore', 'ANK': 'calf'}[nm[:3]] + nm[-1])
        elif nm == 'CHOKER': W[:, IX['neck']] = .85; W[:, IX['head']] = .15
        else: one('jaw' if nm in ('TEETH2', 'GUM2', 'TONGUE') else 'head')
        skin(o, W, NAMES)
        if not o.data.uv_layers.get('k'):                                         # stones counted round a hoop
            l = o.data.uv_layers.new(name='k'); c = v.mean(0); n_ = np.linalg.svd(v - c, full_matrices=False)[2][2] if len(v) > 3 else V((0, 0, 1.)); u1 = np.cross(n_, [.1, .9, .2]); u1 /= np.linalg.norm(u1); u2 = np.cross(n_, u1); N_ = 42 if nm == 'BELT2' else 15 if nm[:4] == 'CUFF' else 18; an = np.arctan2((v - c) @ u2, (v - c) @ u1) / (2 * math.pi) * N_
            for pl in o.data.polygons:
                a = an[list(pl.vertices)]; a = np.where(a.max() - a > N_ / 2, a + N_, a)
                for li, x in zip(pl.loop_indices, a): l.data[li].uv = (x, .5)
    unwrap(G, 60, .002); bake(G, 'GEAR', 1024 if Q else 2048, setup, WORK, 6 if Q else 10, say); [o.data.uv_layers.remove(o.data.uv_layers[k]) for o in G for k in [l.name for l in o.data.uv_layers] if k != 'UV']; [bpy.data.objects.remove(o) for o in list(S.objects) if o not in G]; bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/gear.blend')
# ================================================================ together
if DO == 'join':
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
    for f in ('fur', 'gear'):
        with bpy.data.libraries.load(f'{WORK}/{f}.blend') as (a, b): b.objects = a.objects
        for o in b.objects: S.collection.objects.link(o)
    def pic(name):
        m = bpy.data.materials.get(name); m.use_nodes = True; n = N(m); n.n.clear(); ou = n.add('OutputMaterial'); b = n.add('BsdfPrincipled'); n.link(b.outputs[0], ou.inputs[0]); im = {k: bpy.data.images.load(f'{WORK}/{name}_{k}.png', check_existing=True) for k in ('base', 'orm', 'nor')}; [im[k].scale(1024, 1024) for k in ('orm',) + (('nor',) if name == 'BODY' else ()) if im[k].size[0] > 1024]; im['orm'].colorspace_settings.name = im['nor'].colorspace_settings.name = 'Non-Color'; n.link(n.add('TexImage', image=im['base']).outputs[0], b.inputs['Base Color']); sp = n.add('SeparateColor', i={0: n.add('TexImage', image=im['orm']).outputs[0]}); n.link(sp.outputs[1], b.inputs['Roughness']); n.link(sp.outputs[2], b.inputs['Metallic']); n.link(n.add('NormalMap', i={'Color': n.add('TexImage', image=im['nor']).outputs[0]}).outputs[0], b.inputs['Normal'])
    [pic(k) for k in ('HEAD', 'BODY', 'GEAR')]; L = [o for o in S.objects if o.type == 'MESH']; PAR = {k: None for k in NAMES}; g_ = lambda a, b: [PAR.__setitem__(a + s, b + s if b in ('arm', 'fore', 'hand', 'thigh', 'calf') else b) for s in 'LR']; PAR.update(chest='pelvis', neck='chest', head='neck', jaw='head', earL='head', earR='head', tail0='pelvis'); g_('arm', 'chest'); g_('fore', 'arm'); g_('hand', 'fore'); g_('thigh', 'pelvis'); g_('calf', 'thigh'); g_('foot', 'calf'); [PAR.__setitem__(f'tail{i}', f'tail{i - 1}') for i in range(1, 7)]; [PAR.__setitem__(f'f{i}{j}{s}', f'hand{s}' if j == 0 else f'f{i}{j - 1}{s}') for i in range(5) for j in range(3) for s in 'LR']
    A = rig('Anubis', NAMES, PAR, J); groups = dict(HEAD=['HEAD'], BODY=['BODY', 'TAIL'], GEAR=[o.name for o in L if o.data.materials[0].name == 'GEAR'])
    for nm in ('BODY', 'SASH'):                                                   # his waist stays in his belt when he turns
        o = bpy.data.objects[nm]; gp, gc = o.vertex_groups['pelvis'], o.vertex_groups['chest']; v = co(o)
        for q in o.data.vertices:
            k = float(S_(v[q.index, 2], 1.125, 1.025)); w = {g.group: g.weight for g in q.groups}; c = w.get(gc.index, 0.)
            if k > 0 and c > 0: gc.add([q.index], c * (1 - k), 'REPLACE'); gp.add([q.index], w.get(gp.index, 0.) + c * k, 'REPLACE')
            if nm == 'SASH' and v[q.index, 2] < 1.26:                             # nor does the cloth hang on to his hand
                for g in o.vertex_groups:
                    if g.name[:3] in ('arm', 'for', 'han') or g.name[0] == 'f': x = w.get(g.index, 0.); (gc if k < .5 else gp).add([q.index], x, 'ADD') if x > 0 else None; g.remove([q.index])
            if v[q.index, 2] > .955:                                              # nothing above his belt belongs to a leg
                for g in o.vertex_groups:
                    if g.name.lower().startswith('thigh') and w.get(g.index, 0.) > 0: gp.add([q.index], w[g.index], 'ADD'); g.remove([q.index])
            if nm == 'BODY' and 1.03 > v[q.index, 2] > .94 and c + w.get(gp.index, 0.) > .6: t = .90 + .10 * float(S_(v[q.index, 2], .995, 1.03)); q.co.x *= t; q.co.y = .005 + (q.co.y - .005) * t
    # what the cloth hides is not there: fur cannot come through it
    from mathutils.bvhtree import BVHTree; import bmesh
    o, c_ = bpy.data.objects['BODY'], bpy.data.objects['SASH']; T = BVHTree.FromPolygons([tuple(q.co) for q in c_.data.vertices], [tuple(f.vertices) for f in c_.data.polygons]); gi = {o.vertex_groups[k].index for k in ('pelvis', 'chest')}; TB = BVHTree.FromPolygons([tuple(q.co) for q in o.data.vertices], [tuple(f.vertices) for f in o.data.polygons])
    # and where the cloth goes under the skin it goes all the way, in one soft fold
    E2 = np.array([e.vertices[:] for e in c_.data.edges]); m_ = len(c_.data.vertices); V2 = co(c_); _, j_ = np.unique(np.round(V2 * 2e4).astype(int), axis=0, return_inverse=True); j_ = j_.ravel(); K_ = j_.max() + 1; E2 = j_[E2]; E2 = E2[E2[:, 0] != E2[:, 1]]; deg = np.bincount(E2.ravel(), minlength=K_)[:, None].clip(1)
    def soft(a, n, k=.5):
        x = np.zeros((K_, a.shape[1])); np.maximum.at(x, j_, a) if a.min() >= 0 else x.__setitem__(j_, a)
        for _ in range(n): y = np.zeros_like(x); np.add.at(y, E2[:, 0], x[E2[:, 1]]); np.add.at(y, E2[:, 1], x[E2[:, 0]]); x = x * (1 - k) + y / deg * k
        return x[j_]
    push = np.zeros((m_, 1)); nrm = np.zeros((m_, 3))
    for q in c_.data.vertices:
        p_, no_, _, d_ = TB.find_nearest(q.co); nrm[q.index] = no_
        if d_ < .03 and (q.co - p_).dot(no_) < .0012: push[q.index] = .014
    V2 = V2 - soft(nrm, 3) * soft(push, 3); V3_ = soft(V2, 2, .5); off_ = np.linalg.norm(V2 - V3_, axis=1) > .0035; V2[off_] = V3_[off_]; c_.data.vertices.foreach_set('co', V2.ravel()); print('CLOTH spikes', int(off_.sum()))
    ng = len(c_.vertex_groups); W2 = np.zeros((m_, ng))
    for q in c_.data.vertices:
        for g in q.groups: W2[q.index, g.group] = g.weight
    W2 = soft(W2 / W2.sum(1, keepdims=True).clip(1e-6), 14); [g.remove(range(m_)) for g in c_.vertex_groups]
    for gi_ in range(ng):
        for i in np.where(W2[:, gi_] > .004)[0]: c_.vertex_groups[gi_].add([int(i)], float(W2[i, gi_]), 'REPLACE')
    T = BVHTree.FromPolygons([tuple(q.co) for q in c_.data.vertices], [tuple(f.vertices) for f in c_.data.polygons]); n_ = len(o.data.vertices); hid = np.zeros(n_, bool)
    for q in o.data.vertices:
        if sum(g.weight for g in q.groups if g.group in gi) > .6: h = T.ray_cast(q.co - q.normal * .012, q.normal, .050); hid[q.index] = h[0] is not None; d_ = h[3] - .012 if h[0] else 1.; q.co -= q.normal * max(0., .009 - d_) if h[0] else q.normal * 0.
    E_ = np.array([e.vertices[:] for e in o.data.edges]); P_ = co(o); _, inv = np.unique(np.round(P_ * 2e4).astype(int), axis=0, return_inverse=True); inv = inv.ravel(); H_ = np.ones(inv.max() + 1, bool); np.logical_and.at(H_, inv, hid)
    for _ in range(1): x = H_.copy(); np.logical_and.at(x, inv[E_[:, 0]], H_[inv[E_[:, 1]]]); np.logical_and.at(x, inv[E_[:, 1]], H_[inv[E_[:, 0]]]); H_ = x
    print('UNDER CLOTH', int(H_[inv].sum()), 'of', n_); bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(H_[inv])[0]], context='VERTS'); bm.to_mesh(o.data); bm.free()
    with bpy.data.libraries.load(f'{WORK}/a1.blend') as (a, b): b.objects = ['EYEL', 'EYER']
    em = bpy.data.materials.new('EYES'); E_ = []
    for o, g in zip(b.objects, (1, -1)):                                          # uv: across and up the eyeball, from where it looks
        S.collection.objects.link(o); v = co(o); c = (v.max(0) + v.min(0)) / 2; r_ = (v.max(0) - v.min(0)).max() / 2; f_ = V((g * .58, -.80, .05)); f_ /= np.linalg.norm(f_); t_ = np.cross([0, 0, 1.], f_); t_ /= np.linalg.norm(t_); u_ = np.cross(f_, t_); [o.data.uv_layers.remove(l) for l in list(o.data.uv_layers)]; l = o.data.uv_layers.new(name='UV'); q = (v - c) / r_; uv = np.stack([.5 + .5 * q @ t_, .5 + .5 * q @ u_], 1); l.data.foreach_set('uv', uv[[x.vertex_index for x in o.data.loops]].astype(f32).ravel()); o.data.materials.clear(); o.data.materials.append(em); W = np.zeros((len(v), len(NAMES))); W[:, IX['head']] = 1; skin(o, W, NAMES); say('eye', o.name, c.round(4), r_); E_.append(o.name)
    groups['EYES'] = E_
    for k, ns in groups.items(): o = join('An_' + k, [bpy.data.objects[n] for n in ns]); o.parent = A; m = o.modifiers.new('a', 'ARMATURE'); m.object = A; o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); say(k, len(o.data.polygons))
    bpy.ops.export_scene.gltf(filepath=f'{ROOT}/public/assets/models/anubis.glb', export_format='GLB', export_apply=False, export_animations=False, export_image_format='WEBP', export_image_quality=76, export_yup=True, export_skins=True, export_tangents=False, export_all_influences=False, export_def_bones=False, export_rest_position_armature=True)
