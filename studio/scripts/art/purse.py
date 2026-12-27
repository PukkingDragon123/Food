"""The things money lives in: keys on a hook, leather wallets, and a jar to look through. Photographs of Sketchfab models, credited in art/CREDITS_sketchfab.tsv.
python3 scripts/art/purse.py <folder of fetch.py> <out> [name ...]"""
import sys, os; A = sys.argv[1:]; sys.argv = [sys.argv[0], A[0], 'none', 'none']; sys.path.insert(0, os.path.dirname(__file__)); from shots import *
OUT, PICK = A[1], A[2:]; os.makedirs(OUT, exist_ok=True)
def matte(ms, low=.5, tint=None, sat=1, val=1, metal=None):
    """Nothing in the studio shines like plastic: every surface is at least this rough, and may be dyed."""
    for m in {q.material for o in ms for q in o.material_slots if q.material}:
        m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = next((n for n in N if n.type == 'BSDF_PRINCIPLED'), None)
        if not p: continue
        r, c = p.inputs['Roughness'], p.inputs['Base Color']; p.inputs['Coat Weight'].default_value = 0
        if metal is not None and not p.inputs['Metallic'].links: p.inputs['Metallic'].default_value = metal
        if r.links: k = N.new('ShaderNodeMapRange'); k.inputs['To Min'].default_value = low; k.inputs['To Max'].default_value = .95; L.new(r.links[0].from_socket, k.inputs['Value']); L.new(k.outputs[0], r)
        else: r.default_value = max(low, r.default_value)
        if sat != 1 or val != 1 or tint:
            src = c.links[0].from_socket if c.links else None; h = N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; h.inputs['Value'].default_value = val
            if src: L.new(src, h.inputs['Color'])
            else: h.inputs['Color'].default_value = c.default_value
            out = h.outputs[0]
            if tint: x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*lin(tint), 1); L.new(out, x.inputs[6]); out = x.outputs[2]
            L.new(out, c)
def lamp(c): light('AREA', (-1.7, -2.3, 2.6), c, 95, 1.2, (1, .95, .86)); light('AREA', (2.3, -1.4, 1.0), c, 34, 1.6, (.8, .88, 1)); light('AREA', (.8, 2.0, 2.0), c, 60, .9, (1, .86, .64))
def snap(ms, w, h, name, down=0, pad=1.06, n=48):
    lo, hi = bounds(ms); c = (lo + hi) / 2; d = hi - lo; a = math.radians(down); k = max(d.x * max(1, h / w), (d.z * math.cos(a) + d.y * math.sin(a)) * max(1, w / h) * (h / w if w > h else 1) * (w / h if w > h else 1)) * pad
    lamp(c); camera((c.x, c.y - math.cos(a) * 7, c.z + math.sin(a) * 7), c, 85, k); shot(f'{OUT}/{name}.png'); return lo, hi, k
KEYS = dict(key_iron=((0, -90, 0), 2.6), key_brass=((90, 0, 0), .8), key_fancy=((0, 0, 90), 1.25))
HIDE = dict(wallet_red=('d0603c', .25, 5.2), wallet_tan=('e8a860', .25, 6.6), wallet_green=('86a05a', .2, 5), wallet_navy=('5b80b8', .2, 5), wallet_plum=('b0709c', .2, 4.8), wallet_cream=('f4e2bc', .15, 9))
def one(n):
    fresh()
    if n in KEYS: scene(240, 480, 64, True, (.90, .93, 1), 1.0, 2, look='AgX - Medium High Contrast'); ms = load(n); matte(ms, .42, None, 1, KEYS[n][1]); fit(ms, 1, KEYS[n][0], by=2); print(n, bounds(ms)); snap(ms, 240, 480, n)
    if n in HIDE: scene(360, 360, 64, True, (.90, .93, 1), 1.0, 2, look='AgX - Medium High Contrast'); t, s, v = HIDE[n]; ms = load('wallet'); matte(ms, .72, t, s, v, 0); fit(ms, 1, (0, 0, 0)); print(n, bounds(ms)); snap(ms, 360, 360, n, 8)
    if n in ('cent0', 'cent1', 'cent2'): # real change, lying flat, seen from above
        scene(176, 176, 64, True, (.90, .93, 1), 1.0, 2, look='AgX - Medium High Contrast'); ms = load('change'); o = sorted(ms, key=lambda o: o.name)[(0, 2, 4)[int(n[-1])]]; [bpy.data.objects.remove(x) for x in ms if x is not o]
        d = bounds([o])[1] - bounds([o])[0]; t = min(range(3), key=lambda i: d[i]); matte([o], .5, ('d98a5c', 'f2cf86', 'd6dade')[int(n[-1])], (1.15, .95, .5)[int(n[-1])], (.86, .92, .84)[int(n[-1])]); fit([o], 1, [(0, 0, 90), (0, 0, 0), (90, 0, 0)][t]); snap([o], 176, 176, n, 0, 1.01)
    if n == 'hook': # a brass cup hook, screwed into the board
        scene(120, 160, 64, True, (.90, .93, 1), 1.0, 2, look='AgX - Medium High Contrast'); m = mat('a9793a', rough=.55, metal=.85, coat=0); cyl(0, 0, .82, .2, .07, m, .02, (90, 0, 0)); tube([(0, 0, .82), (0, -.24, .82), (0, -.36, .7), (0, -.36, .5)] + [(.19 - .19 * math.cos(a), -.36, .3 - .19 * math.sin(a)) for a in [i * math.pi / 8 for i in range(9)]] + [(.40, -.36, .42)], .052, m); tube([(-.075, -.05, .82), (.075, -.05, .82)], .012, mat('4a3216', coat=0)); snap(list(scn().objects), 120, 160, n, 6)
    if n == 'jar':
        s = scene(480, 560, 96, True, (.90, .93, 1), 1.0, 2, look='AgX - Medium High Contrast'); s.cycles.film_transparent_glass = True; ms = load('jar'); matte(ms, .7, 'b98a5a', .12, 1.5); fit(ms, 1)
        # the model is one piece; everything under the lid becomes glass you can look through
        g = bpy.data.materials.new('glass'); g.use_nodes = True; N, L = g.node_tree.nodes, g.node_tree.links; N.clear(); f, k, t, d, o = [N.new('ShaderNode' + x) for x in ('LayerWeight', 'MapRange', 'BsdfTransparent', 'BsdfPrincipled', 'OutputMaterial')]; x = N.new('ShaderNodeMixShader'); f.inputs[0].default_value = .30
        t.inputs[0].default_value = (.97, .99, .98, 1); d.inputs['Base Color'].default_value = (.80, .90, .86, 1); d.inputs['Roughness'].default_value = .38; k.interpolation_type = 'SMOOTHERSTEP'; k.inputs['From Min'].default_value = .12; k.inputs['To Min'].default_value = .012; k.inputs['To Max'].default_value = .62; L.new(f.outputs['Facing'], k.inputs[0]); L.new(k.outputs[0], x.inputs[0]); L.new(t.outputs[0], x.inputs[1]); L.new(d.outputs[0], x.inputs[2]); L.new(x.outputs[0], o.inputs[0])
        for b in ms: b.data.materials.append(g); i = len(b.data.materials) - 1; M = b.matrix_world; [setattr(q, 'material_index', i) for q in b.data.polygons if (M @ q.center).z < .868]
        snap(ms, 480, 560, n, 6)
for n in PICK or [*KEYS, *HIDE, 'cent0', 'cent1', 'cent2', 'hook', 'jar']: one(n)
