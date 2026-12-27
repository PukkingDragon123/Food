"""The telephone on the Duet page: resting, and with the receiver off while somebody is on the line. A Sketchfab model, credited in art/CREDITS_sketchfab.tsv.
python3 scripts/art/phone.py <folder of fetch.py> <out> [name ...]"""
import sys, os; A = sys.argv[1:]; sys.argv = [sys.argv[0], A[0], 'none', 'none']; sys.path.insert(0, os.path.dirname(__file__)); from shots import *
OUT, PICK = A[1], A[2:]; os.makedirs(OUT, exist_ok=True)
def one(name, k, w, h, spin, down):
    fresh(); scene(w, h, 96, True, (.90, .93, 1), 1.0, 2, look='AgX - Medium High Contrast'); ms = load('telephone'); red = next(m for m in bpy.data.materials if 'Red' in m.name)
    for o in [o for o in ms if o.name != k]: bpy.data.objects.remove(o)
    o = bpy.data.objects[k]; o.data.materials.clear(); o.data.materials.append(red); N, L = red.node_tree.nodes, red.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); r = p.inputs['Roughness']; p.inputs['Coat Weight'].default_value = 0
    if r.links: q = N.new('ShaderNodeMapRange'); q.inputs['To Min'].default_value = .56; q.inputs['To Max'].default_value = .95; L.new(r.links[0].from_socket, q.inputs['Value']); L.new(q.outputs[0], r)   # painted, not wet
    fit([o], 1, (0, 0, spin)); lo, hi = bounds([o]); c = (lo + hi) / 2; a = math.radians(down); light('AREA', (-1.7, -2.3, 2.6), c, 95, 1.2, (1, .95, .86)); light('AREA', (2.3, -1.4, 1.0), c, 34, 1.6, (.8, .88, 1)); light('AREA', (.8, 2.0, 2.0), c, 70, .9, (1, .86, .64)); d = hi - lo
    camera((c.x, c.y - math.cos(a) * 7, c.z + math.sin(a) * 7), c, 85, max(d.x * max(1, h / w), 0) * 1.06 if w >= h else d.x * 1.06 * h / w); print(name, tuple(round(v, 2) for v in d), flush=True); shot(f'{OUT}/{name}.png')
ALL = dict(phone=('Object_8', 640, 560, -24, 16), phone_up=('Object_12', 760, 560, -20, 22))
for n in PICK or ALL: one(n, *ALL[n])
