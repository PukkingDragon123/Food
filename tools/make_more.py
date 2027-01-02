"""Flat pictures for the recipes people bring -> assets_src/more/: paper bands round the five tins, the loaf of labels, and the carved lion (also public/assets/more/lion.bin for the dough)."""
import numpy as np, os
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as edt
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); A = f'{R}/assets_src/more/'; P = f'{R}/public/assets/more/'; os.makedirs(A, exist_ok=True); os.makedirs(P, exist_ok=True); rng = np.random.default_rng(4)
F = lambda n, s: ImageFont.truetype(f'{R}/assets_src/fonts/{n}', s)
def rough(im, s=.7, k=.16): a = np.asarray(im.convert('RGB'), float) / 255; n = G(rng.normal(size=a.shape[:2]), 1.2) * 3 + G(rng.normal(size=a.shape[:2]), 14) * 18; return Image.fromarray((np.clip(a * (1 + k * .22 * n[..., None]), 0, 1) * 255).astype(np.uint8))
def band(name, bg, ink, big, small, art):                                        # 1024 x 256 wraps once round; the front is the middle
    im = Image.new('RGB', (1024, 256), bg); d = ImageDraw.Draw(im); d.rectangle((0, 12, 1024, 17), fill=ink); d.rectangle((0, 238, 1024, 243), fill=ink)
    z = 74
    while F('YoungSerif-Regular.ttf', z).getlength(big) > 290: z -= 2
    f = F('YoungSerif-Regular.ttf', z); w = d.textlength(big, font=f); d.text((512 - w / 2, 62 + (74 - z) * .6), big, font=f, fill=ink); f2 = F('KleeOne.ttf', 34); w = d.textlength(small, font=f2); d.text((512 - w / 2, 168), small, font=f2, fill=ink)
    for x in (110, 914): art(d, x, 128, ink)
    rough(im).save(A + f'band_{name}.png')
def whisk(d, x, y, c): [d.arc((x - 34 + i * 6, y - 30, x + 34 - i * 6, y + 62), 0, 180, fill=c, width=4) for i in range(5)]; d.rectangle((x - 12, y - 62, x + 12, y + 16), fill=c)
def sun(d, x, y, c): d.ellipse((x - 26, y - 26, x + 26, y + 26), fill=c); [d.line((x + np.cos(a) * 36, y + np.sin(a) * 36, x + np.cos(a) * 62, y + np.sin(a) * 62), fill=c, width=6) for a in np.arange(12) * np.pi / 6]
def squash(d, x, y, c): [d.ellipse((x - 54 + i * 22, y - 34, x - 10 + i * 22, y + 44), outline=c, width=5) for i in range(4)]; d.rectangle((x - 5, y - 58, x + 7, y - 30), fill=c)
def fizz(d, x, y, c): [d.ellipse((x + a - r, y + b - r, x + a + r, y + b + r), outline=c, width=5) for a, b, r in ((-20, 24, 20), (16, 4, 26), (-12, -30, 13), (30, -40, 9), (8, 48, 10))]
def wave(d, x, y, c): [d.line([(x - 60 + i * 4, y - 30 + k * 28 + 10 * np.sin(i * .55)) for i in range(31)], fill=c, width=6) for k in range(3)]
band('matcha', (74, 92, 44), (240, 232, 204), 'MATCHA', 'Uji, first picking', whisk); band('gold', (150, 104, 40), (250, 234, 186), 'GOLD SAND', 'from home. sweet', sun); band('squash', (190, 92, 44), (252, 236, 208), 'KABOCHA', 'pumpkin flour', squash); band('soda', (214, 208, 190), (54, 74, 106), 'SODA', 'one spoon. one.', fizz); band('agar', (70, 108, 124), (240, 236, 220), 'AGAR', 'seaweed, asleep', wave)
im = Image.new('RGB', (512, 320), (232, 222, 196)); d = ImageDraw.Draw(im); d.rectangle((14, 14, 497, 305), outline=(40, 78, 110), width=5); f = F('YoungSerif-Regular.ttf', 82); w = d.textlength('BLUE', font=f); d.text((256 - w / 2, 66), 'BLUE', font=f, fill=(40, 78, 110)); f = F('KleeOne.ttf', 40); w = d.textlength('tastes like lemon', font=f); d.text((256 - w / 2, 190), 'tastes like lemon', font=f, fill=(40, 78, 110)); rough(im).save(A + 'label_blue.png')
# a lion's head for a stamp: few and thick strokes, because shortbread keeps nothing finer than three millimetres
S = 512; im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
def st(pts, r0, r1):
    p = np.array(pts, float); t = np.linspace(0, len(p) - 1, 60); q = np.stack([np.interp(t, range(len(p)), p[:, k]) for k in (0, 1)], 1); k = np.ones(9) / 9; qq = np.pad(q, ((4, 4), (0, 0)), 'edge'); q = np.stack([np.convolve(qq[:, j], k, 'valid') for j in (0, 1)], 1)
    for (x, y), r in zip(q, np.linspace(r0, r1, 60)): d.ellipse((x - r, y - r, x + r, y + r), fill=255)
for i in range(13):                                                              # the mane: thirteen flames
    a = i / 13 * 2 * np.pi - np.pi / 2; c, t = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); st([256 + c * 170, 256 + c * 205 + t * 7, 256 + c * 236 + t * 20], 27, 11)
for x in (-1, 1): d.ellipse((256 + x * 62 - 21, 196, 256 + x * 62 + 21, 246), fill=255); st([(256, 318), (256 + x * 34, 344), (256 + x * 74, 322)], 13, 11)   # eyes, and a mouth that is rather pleased
d.polygon([(214, 262), (298, 262), (256, 312)], fill=255); st([(214, 264), (298, 264)], 9, 9)     # nose
m = np.asarray(im) > 0; h = np.clip(edt(m) / 15, 0, 1); h = G(np.sqrt(1 - (1 - h) ** 2), 2.)
Image.fromarray((h * 255).astype(np.uint8)).save(A + 'lion.png'); n = 97; z = np.asarray(Image.fromarray((h * 255).astype(np.uint8)).resize((n, n), Image.LANCZOS)); open(P + 'lion.bin', 'wb').write(z.tobytes())
