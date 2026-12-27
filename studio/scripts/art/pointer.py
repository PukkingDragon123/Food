"""The little plush arrows that float over the places in the flat: felt, stuffed, stitched by hand, and turned once all the way round. python3 scripts/art/pointer.py <tmp> [--look] -> art/pointer/<colour>.webp, 24 pictures side by side"""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; from sew import mesh, field, made, tube as thread, join; import numpy as np; from PIL import Image
TMP = sys.argv[1]; LOOK = '--look' in sys.argv; OUT = os.path.join(ROOT, 'art/pointer'); os.makedirs(OUT, exist_ok=True); FR, W, H = (1, 420, 480) if LOOK else (24, 116, 132)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def tri(x, y, w, t, b):
    """How far it is to a triangle, wide at height t and with its point at height b."""
    P = np.array([(-w, t), (w, t), (0, b)], float); d = np.full(np.shape(x), 9.); inside = np.full(np.shape(x), True)
    for k in range(3): a, c = P[k], P[(k + 1) % 3]; e = c - a; u = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (e @ e), 0, 1); d = np.minimum(d, np.hypot(x - a[0] - u * e[0], y - a[1] - u * e[1])); inside &= (e[0] * (y - a[1]) - e[1] * (x - a[0])) <= 0
    return np.where(inside, -d, d)
def flat(x, y):
    """The arrow as it is cut out of the felt: below nothing, above how far it is to the edge."""
    q = np.abs(x) - .185 + .11, np.abs(y - .27) - .30 + .11; shaft = np.minimum(np.maximum(*q), 0) + np.hypot(np.maximum(q[0], 0), np.maximum(q[1], 0)) - .11; head = tri(x, y, .285, -.03, -.335) - .125; return smin(shaft, head, .06)
TH, R = .185, .185
def puff(x, y, z): t = np.minimum(-flat(x, y) / R, 1); return (np.sqrt((1 - t) ** 2 + (z / TH) ** 2) - 1) * min(R, TH)
def felt(c):
    m = bpy.data.materials.new('felt' + c); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = n['Principled BSDF']; co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2.1,) * 3; im = n.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.join(ROOT, 'art/cloth/felt.webp')); im.image.colorspace_settings.name = 'Non-Color'; im.projection = 'BOX'; im.projection_blend = .4; l.new(co.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], im.inputs[0])
    r = n.new('ShaderNodeValToRGB'); a, b = np.array(lin(c)), np.array(lin(c)); r.color_ramp.elements[0].color = (*(a * .58), 1); r.color_ramp.elements[0].position = .18; r.color_ramp.elements[1].color = (*np.minimum(b * 1.12, 1), 1); r.color_ramp.elements[1].position = .85; l.new(im.outputs[0], r.inputs[0]); l.new(r.outputs[0], p.inputs['Base Color']); bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .55; bu.inputs['Distance'].default_value = .02; l.new(im.outputs[0], bu.inputs['Height']); l.new(bu.outputs[0], p.inputs['Normal']); p.inputs['Roughness'].default_value = 1; p.inputs['Specular IOR Level'].default_value = .1; p.inputs['Sheen Weight'].default_value = .35; p.inputs['Sheen Roughness'].default_value = .6; p.inputs['Sheen Tint'].default_value = (*np.minimum(a * 1.8 + .06, 1), 1); return m
def edge(d):
    """The line that runs `d` inside the outline."""
    out = []
    for a in np.linspace(0, 2 * math.pi, 1600, endpoint=False):
        lo, hi = .0, 1.2; ux, uy = math.sin(a), math.cos(a)
        for _ in range(26): k = (lo + hi) / 2; lo, hi = (k, hi) if flat(np.array(ux * k), np.array(uy * k + .02)) < -d else (lo, k)
        out.append((ux * lo, uy * lo + .02))
    p = np.array(out); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.vstack([p, p[:1]]), axis=0).T))]); return np.vstack([p, p[:1]]), s
def stitches(n=17, d=.062):
    p, s = edge(d); parts = []; L = s[-1]
    for i in range(n):
        for side in (1, -1):
            u = np.linspace(0, 1, 9); q = (i + .20 + u * .60) / n * L; x, y = np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1]); t = np.minimum(-flat(x, y) / R, 1); z = TH * np.sqrt(1 - (1 - t) ** 2) + .004 + .012 * np.sin(u * math.pi) - .022 * (np.abs(u - .5) * 2) ** 8; parts.append(thread(np.stack([x, y, z * side], 1), .0155, 7))
    return parts
def hem():
    """Where the two halves meet, a corded edge."""
    p, s = edge(-.002); return [thread(np.column_stack([p[:-1], np.zeros(len(p) - 1)])[::3], .0135, 7)]
def build(c, th):
    fresh = [o for o in list(bpy.context.scene.objects)]; [bpy.data.objects.remove(o) for o in fresh]; v, f = field(puff, (-.56, -.60, -.27), (.56, .70, .27), .016); body = mesh('body', v, f); body.data.materials.append(felt(c))
    ps = body.modifiers.new('fuzz', 'PARTICLE_SYSTEM').particle_system.settings; ps.type = 'HAIR'; ps.count = 26000; ps.hair_length = .015; ps.hair_step = 3; ps.brownian_factor = .004; ps.root_radius = .22; ps.tip_radius = .05; ps.radius_scale = .008; ps.length_random = .8; ps.child_type = 'NONE'
    st = made('stitch', stitches(), 'thread', c); st.data.materials.clear(); st.data.materials.append(mat(th, .95, coat=0)); he = made('hem', hem(), 'cord', c); he.data.materials.clear(); he.data.materials.append(mat(c, .95, coat=0)); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
    for o in (body, st, he): o.parent = g
    g.rotation_euler = (math.pi / 2, 0, 0); h = bpy.data.objects.new('h', None); bpy.context.collection.objects.link(h); g.parent = h; return h
for name, c, th in (('red', 'a5331f', 'f6e6c8'), ('honey', 'd8952a', '6a2f12'), ('green', '4f7a3a', 'f3e6b8')):
    if LOOK and name != 'red': continue
    s = scene(W, H, 64 if LOOK else 56, True, (1, .95, .88), .75); g = build(c, th); light('AREA', (-1.6, -2.2, 2.4), (0, 0, .1), 95, 1.4, (1, .93, .82)); light('AREA', (2.2, -1.2, .8), (0, 0, 0), 26, 1.6, (.78, .86, 1)); light('AREA', (.4, 2.2, 1.9), (0, 0, .1), 60, 1.2, (1, .86, .66)); camera((0, -5, .55), (0, 0, .085), ortho=1.30); sheet = Image.new('RGBA', (W * FR, H))
    for i in range(FR):
        g.rotation_euler = (0, 0, i / FR * 2 * math.pi + (.42 if LOOK else 0)); f = os.path.join(TMP, f'ptr_{name}_{i}.png'); s.render.filepath = f; bpy.ops.render.render(write_still=True); sheet.paste(Image.open(f).convert('RGBA'), (i * W, 0))
    sheet.save(os.path.join(TMP, 'pointer_look.png') if LOOK else os.path.join(OUT, f'{name}.webp'), **({} if LOOK else dict(quality=88, method=6))); print('done', name)
