"""The crew's cubby on the rail: the empty cubby from rail.py, with three of the baby portraits playing in it. python3 scripts/art/railcrew.py <tmp> -> art/rail/crew.webp, art/icons/crew.webp"""
import sys, os, math; sys.argv = [sys.argv[0], '/dev/null', sys.argv[1], '--samples', '48']; sys.path.insert(0, os.path.dirname(__file__)); from rail import *; from PIL import ImageEnhance, ImageFilter, ImageChops
fresh(); s = scene(round(PX * W / H), PX, 64, False, (.86, .88, 1), .34, 0, look='AgX - Punchy'); lamp = cubby(); c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o; c.type = 'ORTHO'; c.sensor_fit = 'VERTICAL'; a = math.radians(9); c.ortho_scale = H * math.cos(a); o.location = (0, -4 * math.cos(a), H / 2 + 4 * math.sin(a)); o.rotation_euler = (math.pi / 2 - a, 0, 0); s.render.resolution_x = round(PX * W / H); back = []
for on in (0, 1):
    [bpy.data.objects.remove(x) for x in list(bpy.context.scene.objects) if x.type == 'LIGHT']; light('AREA', (-1.6, -3.2, 2.6), (0, 0, .5), 92 if on else 74, 1.6, (1, .88, .72)); light('AREA', (1.9, -2.4, 1.4), (0, .2, .5), 26, 1.2, (.62, .76, 1))
    if on: light('AREA', lamp, (0, .10, 0), 15, .16, (1, .70, .38)); p = light('POINT', (0, .30, H - .12), (0, 0, 0), 3.4, c=(1, .66, .34)); p.data.shadow_soft_size = .05
    f = os.path.join(OUT, f'_crew{on}.png'); shot(f); back.append(Image.open(f).convert('RGB'))
A = os.path.join(ROOT, 'art'); w0 = back[0].width; K = 4
def tot(n, h, dim, tilt, hop, squash):
    im = Image.open(os.path.join(A, f'baby/{n}.webp')).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 90 else 0).getbbox()); k = h * K / im.height; im = im.resize((round(im.width * k * (2 - squash)), round(im.height * k * squash)), Image.LANCZOS); im = im.rotate(tilt, Image.BICUBIC, expand=True); al = im.getchannel('A'); rgb = ImageEnhance.Brightness(im.convert('RGB')).enhance(dim); r, g, b = rgb.split(); rgb = Image.merge('RGB', (r, g.point(lambda v: int(v * .93)), b.point(lambda v: int(v * .82)))); rgb.putalpha(al); return rgb, hop
sheet = Image.new('RGB', (w0 * 20, PX)); floor = PX * (1 - .235) - 5
for i in range(20):
    on = i > 0; q = (i - 1) / 19 * math.tau; im = back[on].resize((w0 * K, PX * K), Image.LANCZOS).convert('RGBA')
    for n, x, h, ph in ((3, .25, 60, 2.1), (1, .77, 62, 4.2), (0, .50, 72, 0)):
        j = abs(math.sin(q + ph)) if on else 0; t, hop = tot(n, h, .96 if on else .42, 7 * math.sin(q + ph) if on else 0, 11 * j, 1 + (.05 * (j - .5) if on else 0)); sh = Image.new('RGBA', im.size); m = Image.new('L', im.size, 0); from PIL import ImageDraw; ImageDraw.Draw(m).ellipse([(x * w0 - 25) * K, (floor - 5) * K, (x * w0 + 25) * K, (floor + 4) * K], fill=170); sh.putalpha(m.filter(ImageFilter.GaussianBlur(10))); im = Image.alpha_composite(im, sh); lay = Image.new('RGBA', im.size); lay.paste(t, (round(x * w0 * K - t.width / 2), round((floor - hop) * K - t.height)), t); im = Image.alpha_composite(im, lay)
    sheet.paste(im.convert('RGB').resize((w0, PX), Image.LANCZOS), (i * w0, 0))
sheet.save(os.path.join(A, 'rail/crew.webp'), quality=88, method=6); ic = Image.open(os.path.join(A, 'baby/0.webp')).convert('RGBA'); ic.thumbnail((192, 192)); ic.save(os.path.join(A, 'icons/crew.webp'), quality=90)
