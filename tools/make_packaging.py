"""Unbranded kitchen packaging for the ingredients: no names, no marks, no lettering, no barcodes.

Art direction is real print. Every illustration and photograph is sourced: public-domain botanical
plates, Edo-period paintings, Dutch Golden Age etchings and PD/CC0 product photography. Sources and
licences are listed in assets_src/sourced/CREDITS.tsv. This script only does a packaging designer's
Photoshop/Illustrator work: cut-outs, colour grading, layout, typography, JAN barcodes and
ink-on-paper compositing over scanned paper (ambientCG, CC0). Each texture is laid out to the UV
islands built in tools/blender/build_props.py.
    python3 tools/make_packaging.py -> assets_src/packaging/*.png
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, 'assets_src', 'fonts')
SRC = os.path.join(ROOT, 'assets_src', 'sourced')
PAPER = os.path.join(ROOT, 'assets_src', 'paper')
OUT = os.path.join(ROOT, 'assets_src', 'packaging')
os.makedirs(OUT, exist_ok=True)
SS = 2

MARU, MARUB, MARUM = 'ZenMaruGothic-Black.ttf', 'ZenMaruGothic-Bold.ttf', 'ZenMaruGothic-Medium.ttf'
MINCHO, OLD = 'ShipporiMinchoB1-ExtraBold.ttf', 'ZenOldMincho-Bold.ttf'
DELA, KLEE, SERIF, YOUNG = 'DelaGothicOne-Regular.ttf', 'KleeOne-SemiBold.ttf', 'Fraunces-VF.ttf', 'YoungSerif-Regular.ttf'
_fc = {}


def F(name, px):
    k = (name, px)
    if k not in _fc:
        _fc[k] = ImageFont.truetype(os.path.join(FONTS, name), int(px * SS))
    return _fc[k]


def have(file):
    return os.path.exists(os.path.join(SRC, file))


def src(file):
    return Image.open(os.path.join(SRC, file))


# ------------------------------------------------------------------ sourced-image processing
def cutout(file, crop=None, blank=(), tol=30, soft=14, min_area=40, connected=True, fade=0):
    """Lift an illustration off its paper: key the paper colour only where it connects to the border
    (enclosed whites such as cacao pulp stay opaque), drop specks such as plate numbers, and
    decontaminate edge colour so no cream halo remains."""
    im = src(file).convert('RGB')
    if crop:
        im = im.crop(crop)
    a = np.asarray(im).astype(np.float32)
    bd = np.concatenate([a[:5].reshape(-1, 3), a[-5:].reshape(-1, 3), a[:, :5].reshape(-1, 3), a[:, -5:].reshape(-1, 3)])
    pc = np.median(bd, 0)
    d = np.sqrt((((a - pc) * np.array([1.0, 1.15, 0.85])) ** 2).sum(-1))
    lab, _ = ndimage.label(d < tol)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, edge[edge > 0]) if connected else (d < tol)
    alpha = np.where(bg, np.clip((d - (tol - soft)) / soft, 0, 1), 1.0)
    for x0, y0, x1, y1 in blank:
        alpha[y0:y1, x0:x1] = 0
    solid, n = ndimage.label(alpha > 0.5)
    if n:
        sizes = ndimage.sum(np.ones_like(alpha), solid, range(1, n + 1))
        small = np.isin(solid, np.nonzero(sizes < min_area)[0] + 1)
        alpha[ndimage.binary_dilation(small, iterations=2)] = 0
    if fade:  # elements sliced by the crop dissolve instead of ending on a hard line
        hh, ww = alpha.shape
        yy, xx = np.mgrid[0:hh, 0:ww]
        e = np.minimum(np.minimum(xx, ww - 1 - xx), np.minimum(yy, hh - 1 - yy)) / fade
        alpha = alpha * np.clip(e, 0, 1) ** 1.5
    al = alpha[..., None]
    rgb = np.where(al > 0.03, (a - pc * (1 - al)) / np.maximum(al, 0.03), a)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')


def grade(im, warm=1.0, contrast=1.0, sat=1.0, lift=0.0, gamma=1.0):
    """Gentle print-side colour correction (what a designer does before placing a photo)."""
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    a = a ** gamma
    a = (a - 0.5) * contrast + 0.5 + lift
    g = a.mean(-1, keepdims=True)
    a = g + (a - g) * sat
    a *= np.array([warm, 1.0, 2.0 - warm])
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def mono_ink(im, ink, lo_pct=2, hi_pct=90, curve=1.1):
    """Separate an etching/ink painting into one printed ink: paper drops out, strokes keep their tone."""
    g = np.asarray(im.convert('L')).astype(np.float32) / 255
    lo, hi = np.percentile(g, lo_pct), np.percentile(g, hi_pct)
    t = np.clip((g - lo) / max(1e-3, hi - lo), 0, 1)
    rgba = np.zeros(g.shape + (4,), np.float32)
    rgba[..., :3] = ink[:3]
    rgba[..., 3] = (1 - t) ** curve * 255
    return Image.fromarray(rgba.astype(np.uint8), 'RGBA')


# ------------------------------------------------------------------ layout canvas
class Sheet:
    def __init__(self, w, h, base):
        self.w, self.h = w, h
        self.im = Image.new('RGBA', (w * SS, h * SS), base + (255,))
        self.d = ImageDraw.Draw(self.im)

    def _s(self, b):
        return [int(v * SS) for v in b]

    def rect(self, b, fill=None, outline=None, w=1.0, r=0):
        if r:
            self.d.rounded_rectangle(self._s(b), int(r * SS), fill=fill, outline=outline, width=int(w * SS))
        else:
            self.d.rectangle(self._s(b), fill=fill, outline=outline, width=int(w * SS))

    def ell(self, b, fill=None, outline=None, w=1.0):
        self.d.ellipse(self._s(b), fill=fill, outline=outline, width=int(w * SS))

    def line(self, pts, fill, w=1.0):
        self.d.line([(x * SS, y * SS) for x, y in pts], fill=fill, width=max(1, int(w * SS)))

    def text(self, xy, s, font, fill, anchor='mm', spacing=0.0):
        if not spacing:
            self.d.text((xy[0] * SS, xy[1] * SS), s, font=font, fill=fill, anchor=anchor)
            return
        ws = [self.d.textlength(c, font=font) for c in s]
        tot = sum(ws) + spacing * SS * (len(s) - 1)
        x = xy[0] * SS - (tot / 2 if anchor[0] == 'm' else (tot if anchor[0] == 'r' else 0))
        for c, wd in zip(s, ws):
            self.d.text((x + wd / 2, xy[1] * SS), c, font=font, fill=fill, anchor='m' + anchor[1])
            x += wd + spacing * SS

    def vtext(self, xy, s, font, fill, spacing=0.0):
        """Tategaki: top to bottom, one glyph per cell, long-vowel marks turned as in print."""
        x, y = xy
        cell = font.size / SS + spacing
        for i, c in enumerate(s):
            cy = y + i * cell
            if c in 'ー〜':
                g = Image.new('RGBA', (font.size * 2, font.size * 2), (0, 0, 0, 0))
                ImageDraw.Draw(g).text((font.size, font.size), c, font=font, fill=fill, anchor='mm')
                self.im.alpha_composite(g.rotate(-90), (int(x * SS - font.size), int((cy + cell / 2) * SS - font.size)))
            else:
                self.d.text((x * SS, cy * SS), c, font=font, fill=fill, anchor='mt')

    def place(self, art, box, fit='contain', align=(0.5, 0.5), radius=0, oval=False, shadow=0.0):
        """Place an image into box: contain keeps all of it, cover fills and crops."""
        x0, y0, x1, y1 = self._s(box)
        bw, bh = x1 - x0, y1 - y0
        art = art.convert('RGBA')
        if fit == 'cover':
            art = ImageOps.fit(art, (bw, bh), Image.LANCZOS, centering=align)
            ox, oy = x0, y0
        else:
            s = min(bw / art.width, bh / art.height)
            art = art.resize((max(1, int(art.width * s)), max(1, int(art.height * s))), Image.LANCZOS)
            ox, oy = x0 + int((bw - art.width) * align[0]), y0 + int((bh - art.height) * align[1])
        if radius or oval:
            m = Image.new('L', art.size, 0)
            dm = ImageDraw.Draw(m)
            if oval:
                dm.ellipse((0, 0, art.width - 1, art.height - 1), fill=255)
            else:
                dm.rounded_rectangle((0, 0, art.width - 1, art.height - 1), int(radius * SS), fill=255)
            art.putalpha(Image.fromarray(np.minimum(np.asarray(art.getchannel('A')), np.asarray(m))))
        if shadow:
            sh = Image.new('RGBA', art.size, (50, 34, 24, 0))
            sh.putalpha(art.getchannel('A').point(lambda v: int(v * shadow)).filter(ImageFilter.GaussianBlur(5 * SS)))
            self.im.alpha_composite(sh, (ox + 2 * SS, oy + 4 * SS))
        self.im.alpha_composite(art, (ox, oy))

    # ---- typographic furniture: rules, tables, seals, barcodes
    def stamp(self, c, r, lines, col, size=20):
        x, y = c
        self.ell((x - r, y - r, x + r, y + r), outline=col, w=3.0)
        self.ell((x - r + 6, y - r + 6, x + r - 6, y + r - 6), outline=col, w=1.1)
        n = len(lines)
        for i, s in enumerate(lines):
            big = (i == n - 1 and n > 1)
            self.text((x, y + (i - (n - 1) / 2) * size * 1.15), s, F(MARUB, int(size * (1.3 if big else 1))), col)

    def numbered(self, x, y, n, s, col, ink, size=19):
        self.ell((x, y - 12, x + 24, y + 12), fill=col)
        self.text((x + 12, y + 1), str(n), F(MARUB, 15), (255, 255, 255, 255))
        self.text((x + 34, y), s, F(KLEE, size), ink, anchor='lm')

    def table(self, x, y, w, rows, ink, title=None, kw=96, size=13, rh=21):
        top = y
        if title:
            self.text((x + w / 2, y + rh / 2 + 1), title, F(MARUB, size + 1), ink)
            y += rh
            self.line([(x, y), (x + w, y)], ink, 1.2)
        body = y
        for k, v in rows:
            self.text((x + 8, y + rh / 2 + 1), k, F(MARUM, size), ink, anchor='lm')
            if kw:
                self.text((x + kw + 8, y + rh / 2 + 1), v, F(MARUM, size), ink, anchor='lm')
            else:
                self.text((x + w - 8, y + rh / 2 + 1), v, F(MARUM, size), ink, anchor='rm')
            y += rh
            if y < top + (rh if title else 0) + rh * len(rows):
                self.line([(x + 4, y), (x + w - 4, y)], ink[:3] + (90,), 0.8)
        if kw:
            self.line([(x + kw, body), (x + kw, y)], ink, 0.8)
        self.rect((x, top, x + w, y), outline=ink, w=1.4)
        return y

    def jan(self, x, y, digits12, mod=2.2, h=62):
        """Real EAN-13 / JAN symbol (GS1 encoding) with human-readable digits."""
        Lc = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
        Gc = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111']
        Rc = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100']
        par = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
        ds = [int(c) for c in digits12]
        ds.append((10 - sum(d * (3 if i % 2 else 1) for i, d in enumerate(ds)) % 10) % 10)
        bits = [('101', True)] + [((Lc if par[ds[0]][i] == 'L' else Gc)[d], False) for i, d in enumerate(ds[1:7])]
        bits += [('01010', True)] + [(Rc[d], False) for d in ds[7:]] + [('101', True)]
        self.rect((x - 16, y - 8, x + 95 * mod + 10, y + h + 22), fill=(255, 255, 255, 255))
        cx = x
        for pat, guard in bits:
            for b in pat:
                if b == '1':
                    self.rect((cx, y, cx + mod - 0.05, y + h + (8 if guard else 0)), fill=(18, 18, 22, 255))
                cx += mod
        f, k = F(MARUM, 13), (18, 18, 22, 255)
        self.text((x - 8, y + h + 12), str(ds[0]), f, k)
        self.text((x + 24 * mod, y + h + 12), ''.join(map(str, ds[1:7])), f, k, spacing=2.2)
        self.text((x + 71 * mod, y + h + 12), ''.join(map(str, ds[7:])), f, k, spacing=2.2)

    def finish(self, name, paper='white', fibre=0.3, spread=0.35):
        """Ink on stock: downsample, slight ink spread, multiply by the scanned paper."""
        im = self.im.resize((self.w, self.h), Image.LANCZOS).convert('RGB')
        if spread:
            im = im.filter(ImageFilter.GaussianBlur(spread))
        tex = Image.open(os.path.join(PAPER, f'paper_{paper}.jpg')).convert('RGB')
        pt = Image.new('RGB', (self.w, self.h))
        for j, yy in enumerate(range(0, self.h, tex.height)):
            for i, xx in enumerate(range(0, self.w, tex.width)):
                t = tex.transpose(Image.FLIP_LEFT_RIGHT) if (i + j) % 2 else tex
                pt.paste(t.transpose(Image.FLIP_TOP_BOTTOM) if j % 2 else t, (xx, yy))
        p = np.asarray(pt).astype(np.float32)
        a = np.asarray(im).astype(np.float32) * (1 + fibre * (p / p.reshape(-1, 3).mean(0) - 1))
        Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name), optimize=True)
        print('pack', name, (self.w, self.h))


def rgba(c, a=255):
    return tuple(c[:3]) + (a,)


INK = rgba((32, 34, 44))
WHITE = rgba((255, 255, 255))


# ------------------------------------------------------------------ products: no brand, no lettering, just what is inside
def paper(s, col, fibres=5200, seed=3, dark=0.10):
    """unbleached paper: short plant fibres and flecks pressed into the sheet"""
    r = np.random.default_rng(seed); lay = Image.new('RGBA', s.im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    for _ in range(fibres):
        x, y, a, L = r.uniform(0, s.w * SS), r.uniform(0, s.h * SS), r.uniform(0, 3.14), r.uniform(5, 26) * SS / 2
        c = (92, 62, 34) if r.random() < 0.6 else (255, 246, 226); d.line([(x, y), (x + np.cos(a) * L, y + np.sin(a) * L)], fill=c + (int(r.uniform(18, 95 if c[0] < 200 else 60)),), width=int(r.integers(1, 3)))
    s.im.alpha_composite(lay)


def gingham(s, box, col, n):
    """woven check, printed in one ink: two passes laid over each other"""
    x0, y0, x1, y1 = box; k = (x1 - x0) / n; lay = Image.new('RGBA', s.im.size, (0, 0, 0, 0))
    for i in range(0, n, 2):
        t = Image.new('RGBA', s.im.size, (0, 0, 0, 0)); ImageDraw.Draw(t).rectangle([(x0 + i * k) * SS, y0 * SS, (x0 + (i + 1) * k) * SS, y1 * SS], fill=col + (120,)); lay.alpha_composite(t)
    for j in range(0, int((y1 - y0) / k) + 1, 2):
        t = Image.new('RGBA', s.im.size, (0, 0, 0, 0)); ImageDraw.Draw(t).rectangle([x0 * SS, (y0 + j * k) * SS, x1 * SS, min(y1, y0 + (j + 1) * k) * SS], fill=col + (120,)); lay.alpha_composite(t)
    s.im.alpha_composite(lay)


def flour():
    """Kraft flour bag, front | side | back | side: wheat standing all the way round, a gingham hem."""
    W, H = 1680, 1100; s = Sheet(W, H, (222, 194, 150)); paper(s, None)
    ear = cutout('wheat_kohler.jpg', crop=(386, 50, 450, 350), min_area=60, connected=False); al = ear.getchannel('A').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6)); ear.putalpha(al)
    r = np.random.default_rng(11)
    for x, h, t in ((70, 560, -9), (190, 700, 4), (330, 790, -3), (455, 640, 8), (610, 540, -7), (745, 680, 5), (900, 580, -8), (1030, 720, 3), (1175, 790, -4), (1300, 640, 7), (1450, 550, -6), (1590, 690, 5)):
        a = (ear.transpose(Image.FLIP_LEFT_RIGHT) if t > 0 else ear).resize((int(h * SS * ear.width / ear.height), h * SS), Image.LANCZOS).rotate(t, expand=True, resample=Image.BICUBIC)
        s.place(a, (x - a.width / SS / 2, 958 - h, x + a.width / SS / 2, 958 - h + a.height / SS), shadow=0.16)
    gingham(s, (0, 960, W, H), (36, 64, 112), 84); s.line([(0, 960), (W, 960)], (36, 64, 112, 255), 3)
    gingham(s, (0, 0, W, 90), (36, 64, 112), 84); s.line([(0, 90), (W, 90)], (36, 64, 112, 255), 3)
    s.finish('flour.png', 'white', fibre=0.55)


def sugar():
    """Clear film bag: the sugar itself shows through, between two crimped cherry-red bands."""
    W, H = 1200, 900; RED, RDK = rgba((198, 52, 50)), rgba((150, 30, 32)); s = Sheet(W, H, (244, 240, 232))
    r = np.random.default_rng(8); a = np.asarray(s.im).astype(np.float32); h, w = a.shape[:2]
    fine = r.normal(size=(h, w)).astype(np.float32); lump = np.asarray(Image.fromarray(r.normal(size=(h // 90 + 2, w // 90 + 2)).astype(np.float32)).resize((w, h), Image.BICUBIC)); a[..., :3] += (fine * 7 + lump * 1.4)[..., None]; spark = r.random((h, w)) > 0.9975; a[spark, :3] = 255
    s.im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'); s.d = ImageDraw.Draw(s.im)
    for y0, y1 in ((0, 82), (818, H)):
        s.rect((0, y0, W, y1), fill=RED)
        for x in range(0, W, 7): s.line([(x, y0 + 4), (x, y1 - 4)], RDK, 1.2)
    gingham(s, (0, 82, W, 142), (198, 52, 50), 80); gingham(s, (0, 758, W, 818), (198, 52, 50), 80)
    s.finish('sugar.png', 'white', fibre=0.05, spread=0.25)


def butter():
    """Waxed butter paper: a cow at pasture engraved in one green, and the cutting marks along the edge."""
    W, H = 1200, 800; GRN = (52, 104, 78); s = Sheet(W, H, (246, 234, 198)); paper(s, None, 1800, 5)
    gingham(s, (0, 0, W, 96), GRN, 60); gingham(s, (0, 704, W, H), GRN, 60)
    s.place(mono_ink(src('cow_potter.jpg').crop((150, 110, 900, 640)), rgba(GRN), hi_pct=85), (330, 150, 870, 650), fit='cover', align=(0.6, 0.55), oval=True)
    s.ell((322, 142, 878, 658), outline=rgba(GRN), w=3)
    for k in range(21): x = 100 + k * 50; s.line([(x, 672), (x, 688 if k % 5 else 698)], rgba(GRN), 2.4)
    s.finish('butter.png', 'white', fibre=0.22)


def egg_label():
    """The rooster and hen, edge to edge."""
    W, H = 1000, 400; s = Sheet(W, H, (236, 222, 190)); paper(s, None, 1500, 6)
    a = grade(src('rooster_hen_jakuchu.jpg'), contrast=1.05, sat=1.08, lift=0.02); s.place(a.crop((40, 60, 396, 432)), (322, 14, 678, 386), fit='cover', align=(0.5, 0.4), radius=16)
    gingham(s, (0, 0, 306, H), (206, 116, 44), 14); gingham(s, (694, 0, W, H), (206, 116, 44), 14)
    s.finish('egg_label.png', 'white', fibre=0.3)


def cocoa():
    """Cocoa tin: cacao pods painted round the can on dark lacquer."""
    W, H = 1100, 700; GLD = rgba((206, 168, 92)); s = Sheet(W, H, (74, 42, 32))
    for x in range(0, W, 12): s.line([(x, 0), (x, H)], rgba((84, 50, 38)), 4)
    plate = src('cacao_kohler.jpg').convert('RGB'); pd = ImageDraw.Draw(plate)
    for b in ((1000, 90, 1240, 175), (430, 1560, 900, 1650)): pd.rectangle(b, fill=tuple(int(v) for v in np.median(np.asarray(plate.crop((b[0] - 20, b[1] - 20, b[0], b[3]))).reshape(-1, 3), 0)))
    plate = grade(plate.crop((40, 120, 1250, 1660)), contrast=1.05, sat=1.05)
    for cx in (275, 825):
        s.ell((cx - 205, 80, cx + 205, 620), fill=rgba((239, 228, 206))); s.place(plate, (cx - 196, 89, cx + 196, 611), fit='cover', align=(0.5, 0.5), oval=True); s.ell((cx - 205, 80, cx + 205, 620), outline=GLD, w=4)
    for y in (24, 34, 666, 676): s.line([(0, y), (W, y)], GLD, 3)
    s.finish('cocoa.png', 'white', fibre=0.18)


def choco_chips():
    """A pouch that shows what you can bake with it, edge to edge."""
    W, H = 900, 1000; s = Sheet(W, H, (60, 34, 26))
    s.place(grade(src('photo_cookies_board.jpg'), warm=1.03, contrast=1.08, sat=1.06), (0, 110, W, H), fit='cover')
    s.rect((0, 0, W, 110), fill=rgba((92, 50, 36))); gingham(s, (0, 0, W, 110), (248, 226, 200), 34); s.line([(0, 110), (W, 110)], rgba((248, 226, 200)), 4)
    s.finish('choco_chips.png', 'white', fibre=0.1, spread=0.25)


def strawberry_powder():
    """Strawberry plants all the way round."""
    W, H = 1000, 500; s = Sheet(W, H, (247, 232, 222)); paper(s, None, 1500, 7)
    st = cutout('strawberry_oscar.jpg', crop=(14, 30, 694, 870), tol=34, min_area=300, connected=False, fade=10)
    for i, x in enumerate((0, 250, 500, 750)): s.place(st.transpose(Image.FLIP_LEFT_RIGHT) if i % 2 else st, (x - 6, 50, x + 256, 460), shadow=0.18)
    gingham(s, (0, 0, W, 38), (196, 52, 70), 50); gingham(s, (0, 462, W, H), (196, 52, 70), 50)
    s.finish('strawberry.png', 'white', fibre=0.12)


if __name__ == '__main__':
    flour(); sugar(); butter(); egg_label(); cocoa(); choco_chips(); strawberry_powder()
