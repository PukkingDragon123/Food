"""The words on his T-shirt, printed slightly worn. python3 scripts/art/print.py"""
import io, numpy as np; from PIL import Image, ImageDraw, ImageFont, ImageFilter; from fontTools.ttLib import TTFont
f = TTFont('../public/assets/fonts/YoungSerif-Regular.woff2'); f.flavor = None; b = io.BytesIO(); f.save(b); font = lambda s: ImageFont.truetype(io.BytesIO(b.getvalue()), s)
W, H = 1536, 896; im = Image.new('L', (W, H)); d = ImageDraw.Draw(im); d.text((W / 2, 290), 'Claude\u2019s', fill=255, font=font(350), anchor='mm'); d.text((W / 2, 590), 'plan', fill=255, font=font(350), anchor='mm')
a = np.asarray(im).astype(float) / 255; line = Image.new('L', (W, H)); q = ImageDraw.Draw(line); x = np.linspace(360, 1176, 260); y = 812 + 16 * np.sin((x - 360) / 816 * np.pi * 7)
for i in range(len(x)): r = 13 + 4 * np.sin(i * .05); q.ellipse([x[i] - r, y[i] - r, x[i] + r, y[i] + r], fill=255)
l = np.asarray(line).astype(float) / 255; rng = np.random.default_rng(3); n = np.asarray(Image.fromarray((rng.random((H // 3, W // 3)) * 255).astype('uint8')).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.4))).astype(float) / 255; worn = np.clip((n - .30) * 12, .62, 1)
al = np.maximum(a, l) * worn; ink, clay = np.array([43, 34, 30.]), np.array([204, 92, 56.]); rgb = np.where(l[..., None] > .02, clay, ink); out = np.dstack([rgb, al * 255]).astype('uint8'); Image.fromarray(out, 'RGBA').resize((768, 448), Image.LANCZOS).save('art/print_plan.webp', quality=90, method=6)
