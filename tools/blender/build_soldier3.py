"""The soldier, part three: paint, weights, bones.   blender -b --factory-startup --python tools/blender/build_soldier3.py -- uniform | gear   (both at once), then -- join"""
import bpy, sys, os, json, time, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakery import *; from mathutils.kdtree import KDTree
WORK = f'{ROOT}/assets_src/soldier'; T0 = time.time(); say = lambda *a: print('PAINT', round(time.time() - T0), *a, flush=True); DO = sys.argv[-1] if '--' in sys.argv else 'join'; Q = 'quick' in sys.argv; S = bpy.context.scene
Z = np.load(f'{WORK}/w.npz'); BN = [str(k) for k in Z['names']]; J = {k: tuple(map(float, v)) for k, v in zip(BN, Z['J'])}; GEAR = json.load(open(f'{WORK}/gear.json')); FACE = json.load(open(f'{WORK}/face.json'))
def knit(n):
    uv = n.add('SeparateXYZ', i={0: n.add('UVMap', uv_map='k').outputs[0]}).outputs; op = lambda o, a, b=0.: n.add('Math', operation=o, i={0: a, 1: b}).outputs[0]; fx = op('FRACT', uv[0]); d = op('ABSOLUTE', op('SUBTRACT', fx, .5)); row = op('FRACT', op('ADD', uv[1], op('MULTIPLY', d, 1.1))); a = op('MULTIPLY', op('SINE', op('MULTIPLY', row, 3.1416)), op('POWER', op('ABSOLUTE', op('SINE', op('MULTIPLY', d, 6.2832))), .45))
    band = n.ramp(op('SINE', op('MULTIPLY', op('FLOOR', uv[1]), .262)), .80, .82); c = n.mix(band, n.mix(n.ramp(n.big_, .3, .7), (.50, .235, .032), (.66, .355, .070)), (.66, .58, .43)); c = n.mix(n.ramp(a, .55, .10), c, (.115, .050, .012)); c = n.mix(n.mul(n.ramp(n.noise(8, 8, .72, 1), .52, .68), .50), c, (.17, .105, .040)); c = n.mix(n.mul(n.dirt, .55), c, (.055, .032, .014)); return c, .95, 0., n.bump(n.sum(a, n.mul(n.fine, .25)), .0022, .9)
def setup(mat):
    k = mat.name[2:]; n = M(mat); n.add('OutputMaterial') if not any(x.type == 'OUTPUT_MATERIAL' for x in n.n) else None
    if k == 'linen': c, r, m, b = cloth(n, (.47, .39, .27), (.68, .60, .46), 'rough_linen', 9, .62, 1.16, (.105, .070, .040), .80, .0010); c = n.mix(n.mul(n.ramp(n.noise(7, 8, .7, 1.6), .58, .70), .55), c, (.235, .125, .055)); return c, r, m, b
    if k == 'bone': return oldbone(n, True)
    if k == 'skin':                                                              # nineteen, freckled, and he has slept in a field
        at = lambda a: n.add('Attribute', attribute_name=a).outputs['Fac']; c = n.mix(n.ramp(n.big_, .30, .72), (.455, .255, .170), (.590, .355, .250)); c = n.mix(n.mul(at('red'), .38), c, (.560, .165, .105)); fk = n.mul(n.ramp(n.noise(120, 2, .5), .635, .665), n.ramp(at('red'), .10, .55)); c = n.mix(n.mul(fk, .55), c, (.270, .115, .060)); c = n.mix(n.mul(at('lip'), .62), c, (.420, .125, .095)); c = n.mix(n.mul(at('brow'), .55), c, (.120, .062, .034)); c = n.mix(n.mul(at('dk'), .85), c, (.120, .040, .026))
        mud = n.mul(n.ramp(n.noise(11, 9, .74, 1.4), .485, .60), n.ramp(n.fine, .12, .46)); rub = n.ramp(n.add('TexNoise', i={'Vector': n.add('Mapping', i={0: n.co, 2: (.3, .5, .2), 3: (14., 14., 46.)}).outputs[0], 'Scale': 1., 'Detail': 8., 'Roughness': .7}).outputs[0], .50, .66); fleck = n.ramp(n.noise(70, 4, .6), .650, .675); c = n.mix(n.mul(mud, .68), c, (.105, .066, .040)); c = n.mix(n.mul(rub, .42), c, (.150, .098, .062)); c = n.mix(n.mul(fleck, .85), c, (.085, .055, .034)); c = n.mix(n.mul(n.dirt, .60), c, (.120, .058, .034)); return c, n.f(mud, .62, .90), 0., n.bump(n.sum(n.mul(n.noise(420, 3), .35), n.mul(n.big(mud, fleck), .8)), .0005, .5)
    if k == 'hair': c = n.mix(n.ramp(n.noise(90, 5, .6), .3, .7), (.040, .020, .010), (.135, .070, .034)); return n.mix(n.mul(n.dirt, .7), c, (.016, .009, .005)), .74, 0., n.bump(n.fine, .0004, .4)
    if k == 'rubber': v = n.add('TexVoronoi', feature='DISTANCE_TO_EDGE', i={'Vector': n.co, 'Scale': 95.}).outputs[0]; cr = n.mul(n.ramp(v, .05, .0), n.ramp(n.noise(12, 6), .48, .62)); c = n.mix(n.ramp(n.big_, .3, .72), (.078, .080, .058), (.150, .145, .100)); c = n.mix(n.mul(n.edge, .7), c, (.30, .27, .19)); c = n.mix(n.mul(n.ramp(n.mid, .54, .72), .5), c, (.21, .185, .125)); c = n.mix(n.mul(cr, .8), c, (.03, .026, .018)); c = n.mix(n.mul(n.dirt, .75), c, (.030, .024, .016)); return c, n.f(n.ramp(n.mid, .3, .7), .58, .80), 0., n.bump(n.sum(n.mul(cr, -1.), n.mul(n.photo('hessian_230', 11), .5)), .0009, .6)
    if k == 'brass': return metal(n, (.42, .245, .080), (.70, .48, .20), (.16, .085, .030), (.92, .72, .40))
    if k == 'tin': return metal(n, (.17, .172, .170), (.33, .33, .32), (.09, .088, .080), (.62, .62, .60), rust=.8)
    if k == 'steel':
        g = n.add('TexNoise', i={'Vector': n.co, 'Scale': 620., 'Detail': 2.}).outputs[0]; c = n.mix(n.ramp(n.big_, .28, .74), (.066, .078, .052), (.122, .132, .088)); c = n.times(c, g, .72, 1.25, .35, .65); chip = n.big(n.mul(n.edge, n.ramp(n.mid, .42, .55)), n.ramp(n.noise(17, 9, .75, .5), .655, .675)); ru = n.mix(n.ramp(n.fine, .3, .7), (.100, .038, .016), (.245, .100, .038)); c = n.mix(chip, c, ru); c = n.mix(n.mul(chip, n.ramp(n.noise(40, 6, .7), .58, .62)), c, (.42, .41, .39)); run = n.ramp(n.add('TexNoise', i={'Vector': n.add('Mapping', i={0: n.co, 3: (22., 22., 3.)}).outputs[0], 'Scale': 1., 'Detail': 7.}).outputs[0], .60, .72); c = n.mix(n.mul(run, .45), c, (.135, .062, .026)); c = n.mix(n.mul(n.dirt, .7), c, (.036, .030, .020)); return c, n.f(chip, n.f(n.ramp(n.mid, .3, .7), .62, .84), .70), n.mul(chip, .35), n.bump(n.sum(g, n.mul(chip, -1.6)), .0007, .6)
    if k == 'canvas': c, r, m, b = cloth(n, (.215, .175, .100), (.345, .290, .175), 'hessian_230', 7, .5, 1.22, (.040, .029, .017), .85); return n.mix(n.mul(n.ramp(n.noise(5, 6, .65, .8), .58, .66), .5), c, (.085, .062, .036)), r, m, b
    if k == 'webbing': return cloth(n, (.230, .185, .105), (.36, .30, .18), 'hessian_230', 12, .5, 1.2)
    if k == 'burlap': return cloth(n, (.20, .145, .078), (.33, .245, .135), 'hessian_230', 8, .4, 1.3, d=.0020)
    if k == 'hose': c = n.mix(n.ramp(n.big_, .3, .7), (.052, .045, .034), (.098, .084, .062)); c = n.mix(n.mul(n.dirt, .75), c, (.215, .165, .105)); return n.mix(n.mul(n.edge, .4), c, (.135, .115, .085)), .82, 0., n.bump(n.photo('hessian_230', 14), .0008, .5)
    if k == 'strap': return leather(n, (.060, .028, .014), (.130, .065, .032), (.30, .175, .090))
    if k == 'glove': return leather(n, (.070, .034, .017), (.165, .085, .040), (.330, .200, .105), .7)
    if k == 'petal': c = n.mix(n.ramp(n.noise(60, 5), .3, .72), (.42, .012, .008), (.78, .050, .022)); return n.mix(n.mul(n.dirt, .55), c, (.12, .003, .004)), .66, 0., n.bump(n.noise(170, 3), .0006, .5)
    if k == 'pistil': return (.010, .011, .010), .85, 0., n.bump(n.fine, .0012)
    if k == 'stem': return n.mix(n.ramp(n.mid, .3, .7), (.060, .125, .030), (.135, .225, .062)), .8, 0., None
    if k == 'knit': return knit(n)
    if k == 'wool': return n.mix(n.ramp(n.mid, .3, .7), (.42, .195, .030), (.62, .335, .070)), .95, 0., n.bump(n.fine, .0008)
    if k == 'cape':
        c, r, m, b = cloth(n, (.058, .070, .043), (.128, .142, .086), 'rough_linen', 7, .62, 1.18, (.030, .024, .015), .7, .0008); c = n.mix(n.mul(n.ramp(n.noise(14, 9, .75, .8), .56, .66), .65), c, (.180, .165, .110)); mo = n.mul(n.ramp(n.sum(n.noise(7, 9, .75, .6), n.mul(n.dirt, .10)), .585, .635), n.ramp(n.fine, .25, .5)); c = n.mix(mo, c, n.mix(n.ramp(n.fine, .35, .7), (.070, .110, .018), (.200, .255, .050))); return c, n.f(mo, .80, .97), 0., n.bump(n.sum(n.photo('rough_linen', 7), n.mul(mo, 2.)), .0016, .7)
    # the uniform: what it came with, washed out to the colour of rain, and then two winters of mud
    pic = next(x for x in n.n if x.type == 'TEX_IMAGE' and x.outputs[0].links and any(l.to_socket.name == 'Base Color' for l in x.outputs[0].links) or x.type == 'TEX_IMAGE' and '4' in x.image.name).outputs[0]; nm = next(x for x in n.n if x.type == 'NORMAL_MAP').outputs[0]; hsv = n.add('SeparateColor', mode='HSV', i={0: pic}).outputs; hide = n.ramp(hsv[2], .125, .070); belt = n.mul(n.ramp(n.z, 1.045, 1.055), n.ramp(n.z, 1.155, 1.145)); belt = n.mul(belt, n.ramp(hsv[2], .115, .085)); lum = n.add('RGBToBW', i={0: pic}).outputs[0]; g = n.photo('hessian_230', 9)
    c = n.mix(n.ramp(n.big_, .3, .72), (.140, .158, .150), (.225, .240, .218)); c = n.add('MixRGB', blend_type='MULTIPLY', i={0: 1., 1: c, 2: n.add('MixRGB', i={0: n.ramp(lum, .085, .225), 1: (.42, .40, .38, 1), 2: (1.38, 1.36, 1.30, 1)}).outputs[0]}).outputs[0]; c = n.times(c, g, .62, 1.18); c = n.mix(n.mul(n.edge, .30), c, (.37, .37, .32)); c = n.mix(n.mul(n.ramp(n.noise(7, 9, .74, 1.1), .56, .68), .55), c, (.105, .090, .064)); h = n.sum(n.mul(g, .6), 0.)
    P3 = n.add('TexCoord').outputs['Object']
    def patch(at, turn, w, h_, a, b, th):                                          # sewn on by somebody who had to learn it
        p = n.add('VectorRotate', rotation_type='EULER_XYZ', i={0: n.add('VectorMath', operation='SUBTRACT', i={0: P3, 1: at}).outputs[0], 4: turn}).outputs[0]; x = n.add('SeparateXYZ', i={0: p}).outputs; op = lambda o, a_, b_=0.: n.add('Math', operation=o, i={0: a_, 1: b_}).outputs[0]; ax, az = op('ABSOLUTE', op('DIVIDE', op('ADD', x[0], op('MULTIPLY', op('SUBTRACT', n.mid, .5), .010)), w)), op('ABSOLUTE', op('DIVIDE', op('ADD', x[2], op('MULTIPLY', op('SUBTRACT', n.mid, .5), .008)), h_)); mx = op('MAXIMUM', ax, az); near_ = n.ramp(op('ABSOLUTE', x[1]), .085, .075); on = n.mul(n.ramp(mx, 1.0, .975), near_); rim = n.mul(n.mul(n.ramp(mx, .84, .87), n.ramp(mx, 1.12, 1.09)), near_); st = n.ramp(op('SINE', op('MULTIPLY', op('ADD', x[0], x[2]), 620.)), .25, .5); k_ = n.f(n.ramp(op('SUBTRACT', ax, az), -.02, .02), n.ramp(op('SINE', op('MULTIPLY', x[0], 560.)), .30, .55), n.ramp(op('SINE', op('MULTIPLY', x[2], 560.)), .30, .55)); return on, n.mul(rim, k_), n.times(n.mix(n.ramp(n.mid, .3, .7), a, b), n.photo('hessian_230', 13), .5, 1.25), th
    for a in (((-.150, -.050, .640), (0, .22, 0), .052, .058, (.33, .255, .145), (.46, .37, .23), (.62, .06, .035)), ((.235, .02, 1.225), (0, -.10, 1.5), .040, .050, (.125, .165, .235), (.20, .25, .33), (.70, .62, .46)), ((.115, -.12, .885), (0, .12, 0), .030, .026, (.42, .20, .035), (.55, .30, .07), (.07, .06, .05))): on, st, pc, th = patch(*a); c = n.mix(on, c, pc); c = n.mix(st, c, th); h = n.sum(h, n.sum(n.mul(on, .8), n.mul(st, 1.2)))
    lea = n.mix(n.ramp(n.big_, .3, .72), (.020, .012, .008), (.052, .029, .016)); lea = n.mix(n.mul(n.edge, .6), lea, (.150, .088, .046)); lea = n.mix(n.mul(n.ramp(n.mid, .54, .74), .3), lea, (.095, .058, .033)); hl = n.big(hide, belt); c = n.mix(hl, c, lea); zz = n.sum(n.z, n.mul(n.sum(n.mid, n.big_), .26)); mud = n.big(n.mul(n.ramp(zz, .345, .215), n.ramp(n.fine, .18, .42)), n.mul(n.ramp(zz, .80, .36), n.ramp(n.noise(19, 8, .74), .55, .61))); c = n.mix(n.mul(mud, .92), c, n.mix(n.ramp(n.mid, .3, .7), (.100, .066, .038), (.235, .165, .100))); c = n.mix(n.mul(n.dirt, .72), c, (.030, .024, .017))
    return c, n.f(hl, .93, n.f(mud, .56, .92)), 0., n.bump(n.sum(h, n.mul(mud, 1.4)), .0013, .6, nm)
def smooth_w(o, W, n):
    E = np.array([e.vertices[:] for e in o.data.edges]); d = np.bincount(E.ravel(), minlength=len(W))[:, None]
    for _ in range(n): A = np.zeros_like(W); np.add.at(A, E[:, 0], W[E[:, 1]]); np.add.at(A, E[:, 1], W[E[:, 0]]); W = .5 * W + .5 * A / np.maximum(d, 1)
    return W
NAMES = BN + ['eyeL', 'eyeR']; IX = {k: i for i, k in enumerate(NAMES)}; pad = lambda W: np.pad(W, ((0, 0), (0, 2)))
if DO in ('uniform', 'gear'):
    bpy.ops.wm.open_mainfile(filepath=f'{WORK}/geared.blend'); S = bpy.context.scene; C = bpy.data.objects['CLOTHES']
    if DO == 'uniform': C.data.materials[0].name = 'T_uniform'; keep = [C]; skin(C, pad(Z['cl']), NAMES); bake([C], 'UNIFORM', 1024 if Q else 2048, setup, WORK, 8, say)
    else:
        G = [bpy.data.objects[k] for k in GEAR]; WC = Z['cl']; cc = co(C); kd = KDTree(len(cc)); [kd.insert(Vector(p), i) for i, p in enumerate(cc)]; kd.balance()
        for k, r_ in (('GAUZE', .36), ('CAPE', .42), ('SKULL', 1), ('SCARF', .6), ('BAG', .35), ('HELMET', .7)): mod(bpy.data.objects[k], 'DECIMATE', ratio=r_)
        for o in G:
            w = GEAR[o.name][0]; v = co(o); W = np.zeros((len(v), len(NAMES))); one = lambda k: W.__setitem__((slice(None), IX[k]), 1.)
            if isinstance(w, str): one(w)
            elif w[0] == 'blend': a, b = np.array(w[1]), np.array(w[2]); t = np.clip((a[2] - v[:, 2]) / (a[2] - b[2]), 0, 1); h = S_(t, .50, .0); ch = S_(t, .38, .86); W[:, IX['head']] = h; W[:, IX['chest']] = ch; W[:, IX['neck']] = np.maximum(0, 1 - h - ch) + 1e-3
            elif w[0] == 'scarf': k = S_(v[:, 2], 1.525, 1.60); W[:, IX['neck']] = .55 * k; W[:, IX['chest']] = 1 - .55 * k
            elif w[0] == 'face': k = S_(v[:, 2], 1.575, 1.615); W[:, IX['neck']] = 1 - k; W[:, IX['head']] = k
            elif w[0] == 'neck': k = S_(v[:, 2], 1.51, 1.62); W[:, IX['neck']] = 1; W[:, IX['chest']] = 1 - k + 1e-3; W[:, IX['neck']] = k + 1e-3
            elif w[0] == 'parts':
                i = 0
                for b_, m_ in w[1]: W[i:i + m_, IX[b_]] = 1; i += m_
            elif w[0] == 'own': W = pad(Z['bo'][np.load(f'{WORK}/w2.npz')['hands']])
            else:
                for i, p in enumerate(v):
                    for _, j, d in kd.find_n(Vector(p), 10): W[i, :-2] += WC[j] / (d + .02)
                W /= W.sum(1, keepdims=True); arm = [IX[k] for k in ('armL', 'armR', 'foreL', 'foreR')]; W[:, IX['armL']] += W[:, IX['foreL']]; W[:, IX['armR']] += W[:, IX['foreR']]; W[:, arm[2:]] = 0; W[:, arm] *= .80; W[:, IX['chest']] += 1 - W.sum(1); W = smooth_w(o, W, 10)
            skin(o, W, NAMES)
        SEP = {k: bpy.data.objects[k] for k in ('EYEL', 'EYER')}; g = [o for o in G if o.name not in SEP]
        for o in g:
            for l in [l for l in o.data.uv_layers if l.name != 'k']: o.data.uv_layers.remove(l)
            l = o.data.uv_layers.new(name='a'); l.active = l.active_render = True
        ob = join('GEAR', g); bpy.context.view_layer.objects.active = ob; ob.data.uv_layers.active = ob.data.uv_layers['a']; ob.data.uv_layers['a'].active_render = True; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0015, area_weight=.3, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin=.0015); bpy.ops.object.mode_set(mode='OBJECT'); say('unwrapped', len(ob.data.polygons)); bake([ob], 'GEAR', 1024 if Q else 2048, setup, WORK, 8, say); keep = [ob] + list(SEP.values()); ob.data.uv_layers.remove(ob.data.uv_layers['k'])
        for k, m in (('EYEL', plain('EYE', (.045, .017, .008), .78)), ('EYER', bpy.data.materials['EYE'])): SEP[k].data.materials.clear(); SEP[k].data.materials.append(m)
    for o in list(S.objects):
        if o not in keep: bpy.data.objects.remove(o)
    [i.pack() for i in bpy.data.images if i.name.startswith(('UNIFORM_', 'GEAR_'))]; bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/part_{DO}.blend')
else:
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
    for p in ('uniform', 'gear'):
        with bpy.data.libraries.load(f'{WORK}/part_{p}.blend') as (a, b): b.objects = list(a.objects)
        [S.collection.objects.link(o) for o in b.objects if o is not None]
    par = {'pelvis': None, 'chest': 'pelvis', 'neck': 'chest', 'head': 'neck', 'eyeL': 'head', 'eyeR': 'head'}
    for s in 'LR': par |= {'arm' + s: 'chest', 'fore' + s: 'arm' + s, 'hand' + s: 'fore' + s, 'thigh' + s: 'pelvis', 'calf' + s: 'thigh' + s, 'foot' + s: 'calf' + s} | {f'f{i}{k}{s}': f'f{i}{k - 1}{s}' if k else 'hand' + s for i in range(5) for k in range(3)}
    J |= {k: tuple(FACE[k]) for k in ('eyeL', 'eyeR')}; A = rig('Soldier', list(par), par, J)
    for o in [o for o in S.objects if o.type == 'MESH']: m = o.modifiers.new('a', 'ARMATURE'); m.object = A; o.parent = A
    bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/soldier.blend'); out(f'{ROOT}/public/assets/models/soldier.glb'); say({o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in S.objects if o.type == 'MESH'})
