"""One run of the shelf the library and the shop stand on: the wall behind, a line of light under the board above, and the front edge that carries the labels.
python3 scripts/art/shelf.py <out>"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from kit import *; from rail import pic
OUT = sys.argv[1]; WAL = os.path.join(ROOT, 'art/skin/bench.webp'); fresh(); L = 9.2; H = 1.0; s = scene(1656, 360, 96, False, (.86, .88, 1), .26, 0, look='AgX - Punchy')
w1 = pic(mat('#101010', .95), WAL, .42, 90, 1.15); w2 = pic(mat('#111111', .97), WAL, .46, 90, 1.05); w3 = pic(mat('#121212', .95), WAL, .36, 90, 1.35); br = mat('#4a2a14', .95); B = .19
box(0, .55, H / 2, L + 1, .05, H * 3, w2, .002)
for z in (-H, 0, H): box(0, .25, z + B - .03, L + 1, .62, .06, w1, .008); box(0, -.05, z + B / 2, L + 1, .06, B, w3, .012); box(0, -.083, z + B - .012, L + 1, .012, .010, br, .003)
for x in range(-5, 6): l = light('AREA', (x * .92, .16, H - .02), (x * .92, .30, 0), 7.5, .12, (1, .72, .42)); l.data.shape = 'RECTANGLE'; l.data.size_y = .05; l.data.size = .7
light('AREA', (-2.5, -4.2, 3.0), (0, 0, .3), 210, 2.6, (1, .90, .76)); light('AREA', (4, -3, 1.6), (0, 0, .3), 60, 2, (.66, .80, 1)); a = math.radians(9); c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o; c.type = 'ORTHO'; c.sensor_fit = 'VERTICAL'; c.ortho_scale = H * math.cos(a); o.location = (0, -4 * math.cos(a), H / 2 + 4 * math.sin(a)); o.rotation_euler = (math.pi / 2 - a, 0, 0); shot(OUT + '/shelf.png')
