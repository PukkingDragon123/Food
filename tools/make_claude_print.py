"""The words on his T-shirt, printed slightly worn, the way Crumbcraft Studio prints them (studio/scripts/art/print.py); and the cloth
its things are made of (Poly Haven, CC0). -> public/assets/claude/*.webp      python3 tools/make_claude_print.py"""
import io, os, numpy as np; from PIL import Image, ImageDraw, ImageFont, ImageFilter; from fontTools.ttLib import TTFont
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); O = f'{R}/public/assets/claude'; f = TTFont(f'{R}/public/assets/fonts/YoungSerif-Regular.woff2'); f.flavor = None; b = io.BytesIO(); f.save(b); font = lambda s: ImageFont.truetype(io.BytesIO(b.getvalue()), s)
W, H = 1536, 896; im = Image.new('L', (W, H)); d = ImageDraw.Draw(im); d.text((W / 2, 290), 'Claude', fill=255, font=font(372), anchor='mm'); d.text((W / 2, 590), 'term', fill=255, font=font(372), anchor='mm')
a = np.asarray(im).astype(float) / 255; line = Image.new('L', (W, H)); q = ImageDraw.Draw(line); x = np.linspace(360, 1176, 260); y = 812 + 16 * np.sin((x - 360) / 816 * np.pi * 7)
for i in range(len(x)): r = 13 + 4 * np.sin(i * .05); q.ellipse([x[i] - r, y[i] - r, x[i] + r, y[i] + r], fill=255)
l = np.asarray(line).astype(float) / 255; rng = np.random.default_rng(3); n = np.asarray(Image.fromarray((rng.random((H // 3, W // 3)) * 255).astype('uint8')).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.4))).astype(float) / 255; worn = np.clip((n - .30) * 12, .62, 1)
al = np.maximum(a, l) * worn; ink, clay = np.array([43, 34, 30.]), np.array([204, 92, 56.]); rgb = np.where(l[..., None] > .02, clay, ink); Image.fromarray(np.dstack([rgb, al * 255]).astype('uint8'), 'RGBA').resize((768, 448), Image.LANCZOS).save(f'{O}/print.webp', quality=90, method=6)
for k in ('cotton', 'felt', 'knit', 'wood'): Image.open(f'{R}/assets_src/claude/studio/{k}.webp').convert('L').resize((512, 512), Image.LANCZOS).save(f'{O}/{k}.webp', quality=82, method=6)
print({k: os.path.getsize(f'{O}/{k}') >> 10 for k in os.listdir(O)})
