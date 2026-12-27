"""The stamps of the first day: the studio's own icons cut into rubber, like the ones that lie at Japanese railway stations. One colour of ink, uneven where the paper is. python3 scripts/art/stamps.py -> art/stamps/*.webp"""
import os, sys, math, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../'); OUT = os.path.join(R, 'art/stamps'); os.makedirs(OUT, exist_ok=True); N = 1040
FONT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'art/fonts/big.ttf')
SET = [('flat', 'home', 'The flat'), ('build', 'plant', 'Your room'), ('games', 'board', 'Your games'), ('work', 'build', 'Build'), ('ideas', 'muse', 'Ideas'), ('money', 'chest', 'Money'), ('library', 'library', 'Library'), ('film', 'film', 'Films'), ('stage', 'promote', 'Kamishibai'), ('tools', 'tools', 'Tools'), ('find', 'search', 'Find it')]
def shape(k, g):
    c, r = N / 2, N / 2 - g
    if k % 4 == 0: q = r * .24; return [(c - r + q, c - r), (c + r - q, c - r), (c + r, c - r + q), (c + r, c + r - q), (c + r - q, c + r), (c - r + q, c + r), (c - r, c + r - q), (c - r, c - r + q)]
    if k % 4 == 1: return [(c + r * 1.02 * math.cos(math.radians(a)), c + r * 1.02 * math.sin(math.radians(a))) for a in range(-90, 270, 60)]
    if k % 4 == 2: q = r * .11; return [(c - r, c - r), (c - q, c - r), (c, c - r + q), (c + q, c - r), (c + r, c - r), (c + r, c + r), (c + q, c + r), (c, c + r - q), (c - q, c + r), (c - r, c + r)]
    q = r * .3; return [(c - r + q, c - r), (c + r - q, c - r), (c + r, c - r + q * 1.5), (c + r, c + r), (c - r, c + r), (c - r, c - r + q * 1.5)]
for k, (name, icon, word) in enumerate(SET):
    m = Image.new('L', (N, N), 0); d = ImageDraw.Draw(m)
    def ring(g, w): p = shape(k, g); d.line(p + p[:2], fill=255, width=w, joint='curve')
    ring(40, 30); ring(88, 8)
    im = Image.open(os.path.join(R, f'art/icons/{icon}.webp')).convert('RGBA'); im = im.crop(im.getchannel('A').getbbox()); s = 540 / max(im.size) * (1 if k % 4 != 1 else .92); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); a = np.asarray(im, np.float32); al = a[..., 3] / 255; g = cv2.bilateralFilter((a[..., :3] @ [.3, .59, .11]).astype(np.float32), 9, 26, 9); v = g[al > .5]; lo, hi = np.percentile(v, 4), np.percentile(v, 96); g = np.clip((g - lo) / max(1, hi - lo), 0, 1)
    # lino cut: the dark parts stay, the middle becomes lines that follow the light, edges are always there
    yy, xx = np.mgrid[:g.shape[0], :g.shape[1]]; hatch = (np.sin((xx * .8 + yy) * .42) * .5 + .5) * .5 + .24; gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1); edge = np.hypot(gx, gy) > .62; rim = al - cv2.erode(al, np.ones((13, 13))); cut = ((g < hatch) | edge | (rim > .5)) & (al > .5); cut = cv2.GaussianBlur(cut.astype(np.float32), (0, 0), 1.6) > .5
    x, y = (N - im.width) // 2, round(N * (.42 if k % 4 else .435) - im.height / 2); m.paste(Image.fromarray((cut * 255).astype(np.uint8)), (x, y), Image.fromarray(((al > .5) * 255).astype(np.uint8)))
    size = 128
    while True:
        f = ImageFont.truetype(FONT, size); w = d.textlength(word, font=f)
        if w < N * (.60 if k % 4 != 1 else .40): break
        size -= 4
    d.text((N / 2, N * (.79, .765, .775, .80)[k % 4]), word, font=f, fill=255, anchor='mm')
    ink = np.asarray(m.filter(ImageFilter.GaussianBlur(1.4)), np.float32) / 255; rnd = np.random.default_rng(k + 5); big = cv2.resize(rnd.random((9, 9)).astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC); fine = cv2.GaussianBlur(rnd.random((N, N)).astype(np.float32), (0, 0), 2.1); fine = (fine - fine.min()) / (fine.max() - fine.min()); mid = cv2.resize(rnd.random((90, 90)).astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC)
    keep = np.clip(1.18 - np.clip(fine * .9 + mid * .38 - .72 + big * .16, 0, 1) * 4.2, 0, 1) * (.80 + .2 * big); o = np.zeros((N, N, 4), np.uint8); o[..., :3] = (172, 42, 26); o[..., 3] = np.clip(ink * keep * 255, 0, 255); Image.fromarray(o).resize((420, 420), Image.LANCZOS).save(os.path.join(OUT, f'{name}.webp'), quality=88, method=6)
print(len(SET), 'stamps')
