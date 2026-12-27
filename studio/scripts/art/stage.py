"""Kamishibai: the little wooden theatre, its two doors, the tin of drops and the drops. Wood by Poly Haven (CC0), the tin from Sketchfab, credited in art/CREDITS_sketchfab.tsv.
python3 scripts/art/stage.py <folder of fetch.py> <folder with Poly Haven wood> <out> [name ...]"""
import sys, os; A = sys.argv[1:]; sys.argv = [sys.argv[0], A[0], 'none', 'none']; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shots import *
WOOD, OUT, PICK = A[1], A[2], A[3:]; os.makedirs(OUT, exist_ok=True); W, H = 1.6, 1.0
def grain(pic, up=False, size=1.1, dye='ffffff', shift=0, rough=.62, val=1, sat=1):
    m = bpy.data.materials.new(f'{pic}{up}{shift}'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; g = N.new('ShaderNodeNewGeometry'); k = N.new('ShaderNodeMapping'); k.inputs['Scale'].default_value = (1 / size,) * 3; k.inputs['Rotation'].default_value = (0, math.radians(90) if up else 0, 0); k.inputs['Location'].default_value = (shift * .37, 0, shift * .61); L.new(g.outputs['Position'], k.inputs[0])
    def tex(kind, colour): i = N.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{WOOD}/{pic}_{kind}.jpg', check_existing=True); i.projection = 'BOX'; i.projection_blend = .15; i.image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; L.new(k.outputs[0], i.inputs[0]); return i.outputs[0]
    h = N.new('ShaderNodeHueSaturation'); h.inputs['Value'].default_value = val; h.inputs['Saturation'].default_value = sat; L.new(tex('Diffuse', True), h.inputs['Color']); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*lin(dye), 1); L.new(h.outputs[0], x.inputs[6]); L.new(x.outputs[2], p.inputs['Base Color'])
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .22; b.inputs['Distance'].default_value = .01; bw = N.new('ShaderNodeRGBToBW'); L.new(h.outputs[0], bw.inputs[0]); L.new(bw.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); p.inputs['Roughness'].default_value = rough; return m
def board(x, z, w, h, y=0, d=.05, up=False, n=0, b=.008, **k): return box(x, y, z, w, d, h, grain(k.pop('pic', 'stained_pine'), up, shift=n, **k), b)
def brass(): return mat('#a07a3c', .5, 1, 0, 0)
DARK = dict(dye='d8a478', val=1.25, sat=.95); LIGHT = dict(dye='f0c090', val=1.55)
def lamps(): light('AREA', (-2.0, -2.8, 2.6), (0, 0, 0), 120, 1.6, (1, .94, .84)); light('AREA', (2.6, -2.0, .8), (0, 0, 0), 34, 2, (.82, .9, 1)); light('AREA', (0, -.6, 2.4), (0, 0, 0), 26, 1.4, (1, .9, .76))
def frame():
    scene(1480, 1080, 56, True, (.93, .93, 1), .7, 3); t, d = .125, .30
    # a deep box with a lip in front; the picture stands at its back
    for s in (-1, 1): board(s * (W / 2 + t / 2), .0, t, H + .02, -.02, .07, True, 1 + s, **DARK); board(s * (W / 2 + .018), 0, .036, H, d / 2, d, True, 4 + s, **LIGHT); board(s * (W / 2 - .012), 0, .024, H, .005, .03, True, 6 + s, **LIGHT)
    board(0, H / 2 + t / 2, W + 2 * t + .05, t, -.028, .085, False, 9, **DARK); board(0, H / 2 + .018, W, .036, d / 2, d, False, 10, **LIGHT); board(0, H / 2 - .012, W, .024, .005, .03, False, 11, **LIGHT)
    board(0, H / 2 + t + .022, W + 2 * t + .16, .046, -.03, .16, False, 12, b=.014, **DARK)
    board(0, -H / 2 - .07, W + 2 * t + .05, .14, -.028, .085, False, 13, **DARK); board(0, -H / 2 - .018, W, .036, d / 2, d, False, 14, **LIGHT); board(0, -H / 2 + .012, W, .024, .005, .03, False, 15, **LIGHT)
    board(0, -H / 2 - .165, W + 2 * t + .2, .07, -.05, .24, False, 16, b=.016, **DARK)
    for s in (-1, 1):
        for z in (-.33, .33): box(s * (W / 2 + .012), -.066, z, .05, .012, .13, brass(), .003); [cyl(s * (W / 2 + .012), -.076, z + q, .008, .012, mat('#6d5226', .5, 1, 0, 0), .002, (90, 0, 0), 20) for q in (-.045, .045)]
        for z in (H / 2 + .062, -H / 2 - .062): cyl(s * (W / 2 + t / 2), -.076, z, .014, .02, mat('#6d5226', .5, 1, 0, 0), .004, (90, 0, 0), 28)
    ring(0, -.072, H / 2 + t / 2, .03, .006, brass()); cyl(0, -.075, H / 2 + t / 2 + .03, .012, .02, brass(), .003, (90, 0, 0), 24)
    lamps(); camera((0, -6.2, .06), (0, 0, -.015), 98); shot(f'{OUT}/stage.png')
def door():
    scene(420, 520, 56, True, (.93, .93, 1), .7, 3); w, h = W / 2, H
    board(0, 0, w - .02, h - .02, .034, .01, True, 40, **DARK)
    for i in range(5): board(-w / 2 + (i + .5) * w / 5, 0, w / 5 - .004, h - .02, .012, .03, True, i * 3, b=.005, **LIGHT)
    for s in (-1, 1): board(s * (w / 2 - .04), 0, .08, h, -.012, .034, True, 20 + s, **DARK); board(0, s * (h / 2 - .045), w, .09, -.016, .034, False, 23 + s, **DARK)
    board(0, 0, w - .1, .06, -.012, .03, False, 27, **DARK); cyl(w / 2 - .04, -.045, 0, .034, .012, brass(), .004, (90, 0, 0), 40); ring(w / 2 - .04, -.06, -.02, .026, .005, brass())
    light('AREA', (-1.6, -2.6, 2.0), (0, 0, 0), 100, 1.6, (1, .94, .84)); light('AREA', (2.2, -2.0, .6), (0, 0, 0), 32, 2, (.82, .9, 1)); camera((0, -6, 0), (0, 0, 0), 85, 1.0 * 1); bpy.context.scene.camera.data.sensor_fit = 'VERTICAL'; bpy.context.scene.camera.data.ortho_scale = 1.0; bpy.context.scene.render.resolution_x = 416; shot(f'{OUT}/door.png')
def soft(ms, low=.55):
    for m in {q.material for o in ms for q in o.material_slots if q.material}:
        p = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if p and not p.inputs['Roughness'].links: p.inputs['Roughness'].default_value = max(low, p.inputs['Roughness'].default_value)
        elif p: L = m.node_tree.links; k = m.node_tree.nodes.new('ShaderNodeMapRange'); k.inputs['To Min'].default_value = low - .1; k.inputs['To Max'].default_value = .95; L.new(p.inputs['Roughness'].links[0].from_socket, k.inputs['Value']); L.new(k.outputs[0], p.inputs['Roughness'])
def tin():
    scene(520, 620, 56, True, (.93, .93, 1), .8, 3, look='AgX - Medium High Contrast'); ms = load('drops'); soft(ms); fit(ms, 1, (0, 0, 24), by=2); lo, hi = bounds(ms); c = (lo + hi) / 2
    light('AREA', (-1.7, -2.3, 2.2), c, 70, 1.2, (1, .95, .86)); light('AREA', (2.3, -1.4, .6), c, 26, 1.6, (.8, .88, 1)); camera((c.x, c.y - 6.6, c.z + 1.7), c, 85, 1.25); shot(f'{OUT}/tin.png')
DROPS = dict(ichigo='#e2566a', remon='#f0cf4e', meron='#7fbf62', orenji='#f0903c', budou='#8c5fae', hakka='#f3ede0')
def drop(n):
    scene(220, 200, 64, True, (.95, .95, 1), .9, 3); c = DROPS[n]; h_ = c[1:]; m = mat(c, .55, 0, 0, 0, 1, .5); N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; z = N.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value = 90; r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .52; r.inputs['From Max'].default_value = .66; L.new(z.outputs[0], r.inputs['Value']); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[6].default_value = (*lin(h_), 1); x.inputs[7].default_value = (*[min(1, v * .8 + .2) for v in lin(h_)], 1); L.new(r.outputs[0], x.inputs[0]); L.new(x.outputs[2], p.inputs['Base Color']); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .35; b.inputs['Distance'].default_value = .02; L.new(z.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    o = ball(0, 0, 0, .5, m, (1, .86, .46), (0, 0, 0)); v = o.data.vertices
    for q in v:
        R = math.hypot(q.co.x, q.co.y); a = math.atan2(q.co.y, q.co.x)
        if n in ('ichigo', 'orenji', 'meron') and abs(q.co.z) > .02: q.co.z *= 1 - .10 * (1 + math.cos(a * 8)) * min(1, R * 2.4)
        elif R < .26: q.co.z *= .72 + .28 * (R / .26) ** 2
    o.rotation_euler = [math.radians(k) for k in (34, -14, 20)]; light('AREA', (-1.5, -2, 2.2), (0, 0, 0), 60, 1, (1, .95, .86)); light('AREA', (1.6, 1.6, 1), (0, 0, 0), 40, 1, (1, .9, .8)); camera((0, -6, 0), (0, 0, 0), 85, 1.14); shot(f'{OUT}/drop_{n}.png')
for n in PICK or ['frame', 'door', 'tin', *DROPS]:
    fresh(); drop(n) if n in DROPS else globals()[n]()
