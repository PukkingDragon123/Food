"""Photographs the places of the flat that the rooms of the studio are set in, by day and by evening.
python3 scripts/art/flat.py <models> --nobake --noexport --blend flat.blend; python3 scripts/art/places.py flat.blend <out> [--w 1920 --samples 64 --only build,board --light day|night]
The cameras come from shared/places.json, which the live flat flies to, so the photograph takes over where the flight ends."""
import sys, os, json, math; sys.path.insert(0, os.path.dirname(__file__)); import bpy; from mathutils import Vector
arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
bpy.ops.wm.open_mainfile(filepath=sys.argv[1]); import lamps; S = bpy.context.scene; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True); W = arg('--w', 1920); only = [x for x in arg('--only', '').split(',') if x]
def grade(a, b, night):
    """The print: light that spills over its edges, warm highlights, and corners that fall away."""
    import numpy as np; from PIL import Image, ImageFilter
    im = Image.open(a).convert('RGB'); w, h = im.size; x = np.asarray(im, np.float32) / 255; hot = np.clip((x - (.60 if night else .82)) / .4, 0, 1) * x; g = sum(np.asarray(Image.fromarray((hot * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(w * r)), np.float32) / 255 * k for r, k in ((.006, .30), (.022, .34), (.06, .36))); x = 1 - (1 - x) * (1 - np.clip(g * (1.0 if night else .45) * (1, .90, .74), 0, 1))
    x = np.clip(x, 0, 1); x = x * .55 + (x * x * (3 - 2 * x)) * .45; l = x.mean(2, keepdims=True); x = l + (x - l) * (1.22 if night else 1.12); x = x * (1 + (l - .4) * np.array((.10, .02, -.12))) + (1 - l) ** 3 * np.array((-.006, .0, .012) if night else (0, 0, 0))
    yy, xx = np.mgrid[0:h, 0:w]; v = np.hypot((xx / w - .5) * 1.05, (yy / h - .48)); x = x * (1 - np.clip(v - .34, 0, 1)[..., None] * (.85 if night else .42)); Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).save(b, quality=86, method=6)
P = json.load(open(arg('--places', os.path.join(os.path.dirname(__file__), '../../shared/places.json')))); b3 = lambda p: Vector((p[0], -p[2], p[1]))
for o in bpy.data.objects:
    if o.name.startswith('glass'): o.hide_render = False
S.cycles.samples = arg('--samples', 64); S.cycles.use_denoising = True; S.cycles.use_adaptive_sampling = True; S.cycles.adaptive_threshold = .03; S.cycles.max_bounces = 8; S.render.resolution_percentage = 100; S.render.resolution_x, S.render.resolution_y = W, W * 10 // 16; S.render.film_transparent = False; S.render.use_persistent_data = True; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Punchy'
c = bpy.data.cameras.new('place'); o = bpy.data.objects.new('place', c); S.collection.objects.link(o); S.camera = o; c.sensor_fit = 'VERTICAL'; c.clip_start = .02
# the board room looks at bare cork: the pinned pictures would lie under the cards
cork = next(m for m in bpy.data.materials if 'cork' in m.name.lower() and any(n.type == 'TEX_IMAGE' for n in m.node_tree.nodes)); bpy.ops.mesh.primitive_plane_add(size=1, location=(1.0, 1.205, 1.44)); bare = bpy.context.object; bare.scale = (1.62, .80, 1); bare.rotation_euler = (math.pi / 2, 0, 0); bare.data.materials.append(cork); u = bare.data.uv_layers.active; [setattr(l, 'uv', (l.uv[0] * 1.62 * 3.1, l.uv[1] * .80 * 3.1)) for l in u.data]; print('cork', cork.name)
for night in (False, True):
    n = 'night' if night else 'day'
    if arg('--light', n) != n: continue
    lamps.lights(S, night); S.view_settings.exposure = .55 if night else .15
    for k, p in P.items():
        if only and k not in only: continue
        bare.hide_render = k != 'board'; o.location = b3(p['eye']); o.rotation_euler = (b3(p['look']) - b3(p['eye'])).to_track_quat('-Z', 'Y').to_euler(); c.angle = math.radians(p.get('fov', 25)); c.dof.use_dof = bool(p.get('stop')); c.dof.focus_distance = p.get('focus') or (b3(p['look']) - b3(p['eye'])).length; c.dof.aperture_fstop = p.get('stop', 4)
        S.render.filepath = os.path.join(OUT, f'{k}_{n}.png'); bpy.ops.render.render(write_still=True); grade(S.render.filepath, os.path.join(OUT, f'{k}_{n}.webp'), night); print('place', k, n, flush=True)
