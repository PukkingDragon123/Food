"""Japanese supermarket packaging for the cookie-recipe ingredients (invented brands).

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


# ------------------------------------------------------------------ products
def flour():
    """Paper flour bag wrap: front | right side | back | left side (bag 0.16 x 0.10 x 0.30 m)."""
    W, H = 1680, 1100
    IND, RED = rgba((36, 52, 102)), rgba((186, 54, 40))
    s = Sheet(W, H, (247, 243, 233))
    s.rect((0, 0, W, 112), fill=IND)
    s.rect((0, 112, W, 117), fill=RED)
    s.rect((0, 1076, W, H), fill=IND)
    # front 0..520
    s.text((260, 50), 'こむぎ日和', F(MARU, 50), WHITE, spacing=6)
    s.text((260, 93), 'KOMUGI-BIYORI  ·  SINCE 1951', F(SERIF, 13), rgba((198, 208, 234)), spacing=2.4)
    if have('wheat_kohler.jpg'):
        s.place(cutout('wheat_kohler.jpg', crop=(124, 2, 352, 500), min_area=60, connected=False, fade=26), (6, 136, 330, 672), align=(0.5, 1.0))
    s.vtext((436, 150), '薄力粉', F(MINCHO, 112), INK, spacing=-8)
    s.vtext((356, 158), '小麦粉', F(MARUB, 26), IND, spacing=8)
    s.stamp((436, 590), 50, ['国内産', '小麦', '100%'], RED, size=17)
    s.text((260, 690), 'お菓子・天ぷら・ホットケーキに', F(KLEE, 24), INK)
    if have('photo_cookies_board.jpg'):
        s.place(grade(src('photo_cookies_board.jpg'), warm=1.03, contrast=1.06, sat=1.04), (40, 714, 480, 904), fit='cover', align=(0.5, 0.55), radius=12)
        s.rect((40, 714, 480, 904), outline=IND, w=1.5, r=12)
        s.rect((40, 714, 206, 744), fill=IND, r=10)
        s.rect((40, 730, 206, 744), fill=IND)
        s.text((123, 730), 'クッキーやケーキに', F(MARUB, 15), WHITE)
        s.text((470, 892), '※写真はイメージです', F(MARUM, 11), WHITE, anchor='rm')
    s.text((40, 968), '1kg', F(YOUNG, 76), INK, anchor='lm')
    s.text((300, 950), '内容量', F(MARUM, 15), INK, anchor='lm')
    s.text((300, 978), 'ふるわずに使える', F(MARUB, 18), IND, anchor='lm')
    s.text((300, 1002), 'さらさらタイプ', F(MARUB, 18), IND, anchor='lm')
    s.text((260, 1046), 'SOFT WHEAT FLOUR  —  FOR CAKES & COOKIES', F(SERIF, 14), IND, spacing=1.2)
    # sides
    ear = cutout('wheat_kohler.jpg', crop=(386, 50, 450, 350), min_area=60, connected=False) if have('wheat_kohler.jpg') else None
    for sx, note in ((520, '湿気の少ない涼しい所で'), (1360, '開封後はしっかり封をして')):
        s.line([(sx + 1, 117), (sx + 1, 1076)], rgba(IND, 60), 1)
        s.vtext((sx + 160, 150), 'こむぎ日和', F(MARU, 42), IND, spacing=6)
        s.vtext((sx + 160, 440), '国内製粉', F(MARUB, 22), INK, spacing=6)
        s.text((sx + 160, 610), note, F(MARUM, 13), INK)
        if ear is not None:
            s.place(ear, (sx + 60, 640, sx + 260, 1050), align=(0.5, 1.0))
    # back 840..1360
    bx = 840
    s.text((bx + 260, 160), 'おいしいクッキーの作り方', F(MARU, 30), IND)
    s.line([(bx + 40, 186), (bx + 480, 186)], RED, 2)
    steps = ['バター60gを室温でやわらかくする', '砂糖40gを加え、白っぽくなるまで混ぜる', '溶き卵20gを少しずつ加えて混ぜる',
             '薄力粉120gをふるい入れ、さっくり混ぜる', 'ひとまとめにして冷蔵庫で30分休ませる', '5mmにのばして型で抜き、170℃で12分焼く']
    for i, st in enumerate(steps):
        s.numbered(bx + 40, 222 + i * 40, i + 1, st, IND, INK)
    y = s.table(bx + 40, 470, 300, [('名称', '小麦粉'), ('原材料名', '小麦（国産）'), ('内容量', '1kg'), ('賞味期限', '枠外下部に記載'),
                                   ('保存方法', '直射日光・高温多湿を避ける'), ('製造者', 'こむぎ日和製粉株式会社')], INK, kw=78, size=12)
    s.table(bx + 352, 470, 128, [('熱量', '349kcal'), ('たんぱく質', '8.3g'), ('脂質', '1.5g'), ('炭水化物', '75.8g'), ('食塩相当量', '0g')],
            INK, title='栄養成分表示', kw=0, size=11, rh=20)
    s.text((bx + 416, 604), '100gあたり', F(MARUM, 10), INK)
    s.text((bx + 40, y + 22), '北海道小麦町1-2-3　お客様相談室 0120-000-000', F(MARUM, 12), INK, anchor='lm')
    s.text((bx + 40, y + 42), 'アレルギー物質：小麦', F(MARUB, 12), RED, anchor='lm')
    s.jan(bx + 64, 880, '490123456101')
    s.rect((bx + 380, 878, bx + 470, 968), outline=INK, w=1.4, r=8)
    s.text((bx + 425, 908), '紙', F(MARUB, 30), INK)
    s.text((bx + 425, 948), '外袋', F(MARUM, 13), INK)
    s.finish('flour.png', 'white', fibre=0.4)


def sugar():
    """Pillow-pack film bag: front half | back half, crimp seals top and bottom."""
    W, H = 1200, 900
    RED, RDK = rgba((198, 38, 44)), rgba((150, 24, 30))
    s = Sheet(W, H, (250, 249, 246))
    for y0, y1 in ((0, 82), (818, H)):
        s.rect((0, y0, W, y1), fill=RED)
        for x in range(0, W, 7):
            s.line([(x, y0 + 4), (x, y1 - 4)], RDK, 1.2)
    x0 = 0
    s.text((300, 128), '鶴印', F(OLD, 44), RED, spacing=10)
    s.text((300, 166), 'TSURU-JIRUSHI', F(SERIF, 12), RED, spacing=3)
    s.ell((150, 190, 450, 490), fill=rgba((244, 236, 220)))
    if have('cranes_jakuchu.jpg'):
        s.place(grade(src('cranes_jakuchu.jpg').crop((0, 60, 440, 560)), contrast=1.1, lift=0.02), (160, 200, 440, 480), fit='cover', align=(0.45, 0.5), oval=True)
    s.ell((150, 190, 450, 490), outline=RED, w=3)
    s.ell((160, 200, 440, 480), outline=rgba(RED, 120), w=1)
    s.text((300, 598), '上白糖', F(MINCHO, 128), INK, spacing=8)
    s.text((300, 690), 'しっとり、溶けやすい。', F(KLEE, 28), INK)
    s.rect((230, 728, 370, 782), fill=RED, r=27)
    s.text((300, 756), '1kg', F(YOUNG, 34), WHITE)
    x0 = 600
    s.text((x0 + 300, 130), '使いかたの目安', F(MARU, 26), RED)
    for i, (k, v) in enumerate([('大さじ1', '9g'), ('小さじ1', '3g'), ('カップ1', '130g')]):
        s.text((x0 + 200, 180 + i * 38), k, F(KLEE, 24), INK)
        s.text((x0 + 400, 180 + i * 38), v, F(KLEE, 24), INK)
    s.line([(x0 + 120, 300), (x0 + 480, 300)], RED, 1.5)
    y = s.table(x0 + 110, 330, 230, [('名称', '砂糖'), ('原材料名', '原料糖'), ('内容量', '1kg'), ('製造者', '鶴印製糖株式会社')], INK, kw=72, size=12)
    s.table(x0 + 352, 330, 130, [('熱量', '391kcal'), ('たんぱく質', '0g'), ('脂質', '0g'), ('炭水化物', '99.3g')], INK, title='栄養成分表示', kw=0, size=11, rh=20)
    s.text((x0 + 300, y + 34), '砂糖は品質の変化が少ないため、賞味期限の表示を省略しています。', F(MARUM, 12), INK)
    s.jan(x0 + 190, 600, '490123456202')
    s.rect((x0 + 420, 600, x0 + 480, 660), outline=INK, w=1.4, r=6)
    s.text((x0 + 450, 630), 'プラ', F(MARUB, 16), INK)
    s.finish('sugar.png', 'white', fibre=0.1, spread=0.25)


def butter():
    """Foil-laminated paper wrap for a 200 g block: back strip | top face | front strip (ruler), end flaps."""
    W, H = 1200, 800
    GRN, CRM, GLD = rgba((30, 86, 64)), rgba((246, 238, 214)), rgba((200, 164, 86))
    s = Sheet(W, H, (243, 235, 210))
    for x in range(0, W, 10):
        s.line([(x, 0), (x, H)], rgba((236, 226, 196)), 3)
    s.rect((290, 132, 910, 668), fill=GRN, r=18)
    s.rect((302, 144, 898, 656), outline=GLD, w=2.4, r=12)
    s.rect((310, 152, 890, 648), outline=rgba(GLD, 120), w=1, r=10)
    s.ell((454, 166, 746, 426), fill=CRM)
    if have('cow_potter.jpg'):
        s.place(mono_ink(src('cow_potter.jpg').crop((150, 110, 900, 640)), GRN, hi_pct=85), (470, 180, 730, 412), fit='cover', align=(0.6, 0.55), oval=True)
    elif have('photo_butter.jpg'):
        s.place(grade(src('photo_butter.jpg'), warm=1.03), (462, 174, 738, 418), fit='cover', oval=True)
    s.ell((454, 166, 746, 426), outline=GLD, w=3)
    s.text((600, 474), 'みどり牧場', F(MARU, 44), CRM, spacing=4)
    s.text((600, 542), 'BUTTER', F(YOUNG, 56), GLD, spacing=12)
    s.text((600, 606), '食塩不使用　200g', F(MARUB, 24), CRM)
    for x in (130, 1070):
        s.vtext((x, 220), 'バター', F(MARU, 48), GRN, spacing=6)
        s.vtext((x, 470), '要冷蔵', F(MARUB, 24), GRN, spacing=4)
    s.text((600, 700), '10gごとの目盛り　—　包丁を当てて切り分けてください', F(MARUM, 17), GRN)
    for k in range(21):
        x = 100 + k * 50
        s.line([(x, 722), (x, 740 if k % 5 else 750)], GRN, 2)
        if k % 5 == 0:
            s.text((x, 766), f'{k * 10}g', F(MARUM, 12), GRN)
    s.text((600, 68), '北海道の牧場から　しぼりたての生乳でつくりました', F(KLEE, 20), GRN)
    s.finish('butter.png', 'white', fibre=0.22)


def egg_label():
    W, H = 1000, 400
    ORG, BRN = rgba((214, 112, 36)), rgba((72, 50, 34))
    s = Sheet(W, H, (247, 240, 226))
    art = 'rooster_hen_jakuchu.jpg' if have('rooster_hen_jakuchu.jpg') else None
    if art:
        s.place(grade(src(art).crop((0, 20, 469, 560)), contrast=1.05, sat=1.06, lift=0.02), (26, 26, 330, 374), fit='cover', align=(0.5, 0.4), radius=10)
        s.rect((26, 26, 330, 374), outline=BRN, w=1.5, r=10)
    s.text((640, 92), 'こっこ農園の', F(KLEE, 34), BRN)
    s.text((640, 170), '平飼いたまご', F(MINCHO, 64), INK, spacing=2)
    s.line([(400, 222), (880, 222)], ORG, 2)
    s.text((640, 262), 'Mサイズ　6個入', F(MARUB, 30), ORG)
    s.text((640, 318), '賞味期限 12.24　要冷蔵（10℃以下）', F(MARUM, 18), BRN)
    s.text((640, 350), '生食の場合は賞味期限内にお召しあがりください', F(MARUM, 13), BRN)
    s.stamp((918, 74), 46, ['朝採り'], ORG, size=22)
    s.finish('egg_label.png', 'white', fibre=0.3)


def cocoa():
    """Tin label, repeats twice around the can."""
    W, H = 1100, 700
    CRM, GLD = rgba((240, 226, 200)), rgba((206, 168, 92))
    s = Sheet(W, H, (78, 46, 36))
    for x in range(0, W, 12):
        s.line([(x, 0), (x, H)], rgba((86, 52, 40)), 4)
    s.ell((330, 70, 770, 630), fill=rgba((239, 228, 206)))
    if have('cacao_kohler.jpg'):
        plate = src('cacao_kohler.jpg').convert('RGB')
        pd = ImageDraw.Draw(plate)
        for b in ((1000, 90, 1240, 175), (430, 1560, 900, 1650)):  # family + species captions
            pc = tuple(int(v) for v in np.median(np.asarray(plate.crop((b[0] - 20, b[1] - 20, b[0], b[3]))).reshape(-1, 3), 0))
            pd.rectangle(b, fill=pc)
        plate = plate.crop((40, 120, 1250, 1660))
        s.place(grade(plate, contrast=1.05, sat=1.05), (340, 80, 760, 620), fit='cover', align=(0.5, 0.5), oval=True)
    s.ell((330, 70, 770, 630), outline=GLD, w=4)
    s.ell((342, 82, 758, 618), outline=rgba(GLD, 140), w=1.2)
    s.vtext((190, 120), 'ピュアココア', F(MARU, 56), CRM, spacing=4)
    s.vtext((905, 150), '砂糖不使用', F(MARUB, 30), CRM, spacing=6)
    s.text((905, 520), '100g', F(YOUNG, 40), GLD)
    s.text((550, 664), 'PURE COCOA POWDER', F(YOUNG, 28), GLD, spacing=6)
    s.rect((470, 14, 630, 52), outline=GLD, w=2, r=19)
    s.text((550, 34), 'カカオ100%', F(MARUB, 20), GLD)
    s.finish('cocoa.png', 'white', fibre=0.18)


def choco_chips():
    W, H = 900, 1000
    CRM, ROSE = rgba((248, 234, 216)), rgba((226, 142, 152))
    s = Sheet(W, H, (60, 34, 26))
    if have('photo_cookies_board.jpg'):
        s.place(grade(src('photo_cookies_board.jpg'), warm=1.03, contrast=1.06, sat=1.06), (0, 470, 900, 1000), fit='cover')
        fade = Image.new('RGBA', (W * SS, 160 * SS), (60, 34, 26, 0))
        fade.putalpha(Image.fromarray(np.linspace(255, 0, 160 * SS)[:, None].repeat(W * SS, 1).astype(np.uint8)))
        s.im.alpha_composite(fade, (0, 470 * SS))
    s.rect((0, 0, W, 110), fill=rgba((176, 84, 98)))
    s.text((450, 56), 'おかし作りに', F(KLEE, 46), CRM, spacing=4)
    s.text((450, 238), 'チョコ', F(DELA, 140), CRM)
    s.text((450, 392), 'チップ', F(DELA, 140), ROSE)
    s.rect((150, 908, 750, 968), fill=rgba((40, 22, 16), 210), r=30)
    s.text((450, 938), '焼いても溶けにくい　80g', F(MARUB, 28), CRM)
    s.finish('choco_chips.png', 'white', fibre=0.1, spread=0.25)


def strawberry_powder():
    W, H = 1000, 500
    RED, INKR = rgba((196, 52, 70)), rgba((96, 36, 44))
    s = Sheet(W, H, (248, 236, 232))
    if have('strawberry_oscar.jpg'):
        st = cutout('strawberry_oscar.jpg', crop=(14, 30, 694, 870), tol=34, min_area=300, connected=False, fade=10)
        s.place(st, (14, 36, 290, 468), shadow=0.22)
        s.place(st.transpose(Image.FLIP_LEFT_RIGHT), (710, 36, 986, 468), shadow=0.22)
    s.text((500, 190), 'いちごパウダー', F(MARU, 52), RED)
    s.text((500, 262), 'フリーズドライ', F(KLEE, 26), INKR)
    s.text((500, 298), '国産いちご使用', F(KLEE, 22), INKR)
    s.text((500, 362), '30g', F(YOUNG, 40), RED)
    s.finish('strawberry.png', 'white', fibre=0.12)


if __name__ == '__main__':
    flour(); sugar(); butter(); egg_label(); cocoa(); choco_chips(); strawberry_powder()
