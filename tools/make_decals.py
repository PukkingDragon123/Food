"""Printed appliance graphics (dial scales, Japanese control labels, logos) rendered with PIL.
Opaque panel textures, UV-mapped onto modeled control panels in Blender.
python3 tools/make_decals.py  ->  assets_src/decals/*.png
"""
import math, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, 'assets_src', 'fonts')
OUT = os.path.join(ROOT, 'assets_src', 'decals')
os.makedirs(OUT, exist_ok=True)
SS = 3  # supersample


def F(name, px):
    return ImageFont.truetype(os.path.join(FONTS, name), int(px * SS))


MARU = 'ZenMaruGothic-Bold.ttf'
MARU_M = 'ZenMaruGothic-Medium.ttf'
SERIF = 'Fraunces-VF.ttf'


class Canvas:
    def __init__(self, w, h, bg):
        self.w, self.h = w, h
        self.im = Image.new('RGBA', (w * SS, h * SS), bg)
        self.d = ImageDraw.Draw(self.im)

    def text(self, xy, s, font, fill, anchor='mm', spacing=0):
        x, y = xy
        if spacing:
            # manual letter spacing for logos
            widths = [self.d.textlength(c, font=font) for c in s]
            tot = sum(widths) + spacing * SS * (len(s) - 1)
            cx = x * SS - tot / 2
            for c, w in zip(s, widths):
                self.d.text((cx + w / 2, y * SS), c, font=font, fill=fill, anchor='mm')
                cx += w + spacing * SS
            return
        self.d.text((x * SS, y * SS), s, font=font, fill=fill, anchor=anchor)

    def line(self, pts, fill, w):
        self.d.line([(x * SS, y * SS) for x, y in pts], fill=fill, width=max(1, int(w * SS)), joint='curve')

    def circle(self, c, r, fill=None, outline=None, w=1):
        x, y = c
        self.d.ellipse([(x - r) * SS, (y - r) * SS, (x + r) * SS, (y + r) * SS], fill=fill, outline=outline, width=max(1, int(w * SS)))

    def rrect(self, box, r, fill=None, outline=None, w=1):
        x0, y0, x1, y1 = box
        self.d.rounded_rectangle([x0 * SS, y0 * SS, x1 * SS, y1 * SS], r * SS, fill=fill, outline=outline, width=max(1, int(w * SS)))

    def save(self, name, grain=0.0):
        im = self.im.resize((self.w, self.h), Image.LANCZOS)
        if grain:
            # faint print/plastic mottling so panels aren't flat digital color
            import random
            n = Image.effect_noise((self.w, self.h), 24).convert('L').filter(ImageFilter.GaussianBlur(1.2))
            im = Image.composite(im, Image.blend(im, Image.merge('RGBA', (n, n, n, im.split()[3])), grain), Image.new('L', im.size, 255))
        im.convert('RGB').save(os.path.join(OUT, name), quality=95)
        print('decal', name, im.size)


def dial_scale(c, cx, cy, r, labels, a0, a1, ink, font, major_len=9, minor=4, title=None, tfont=None, unit=None):
    """Arc of ticks from angle a0..a1 (deg, 0 = up, clockwise) with labels [(t, text)]."""
    n = (len(labels) - 1) * (minor + 1)
    for i in range(n + 1):
        t = i / n
        a = math.radians(a0 + (a1 - a0) * t)
        major = i % (minor + 1) == 0
        l = major_len if major else major_len * 0.5
        p0 = (cx + math.sin(a) * r, cy - math.cos(a) * r)
        p1 = (cx + math.sin(a) * (r + l), cy - math.cos(a) * (r + l))
        c.line([p0, p1], ink, 2.2 if major else 1.3)
    for t, s in labels:
        a = math.radians(a0 + (a1 - a0) * t)
        rr = r + major_len + 13
        c.text((cx + math.sin(a) * rr, cy - math.cos(a) * rr), s, font, ink)
    if title:
        c.text((cx, cy + r + major_len + 30), title, tfont, ink)


def toaster_panel():
    # face 0.085 x 0.20 m -> 170 x 400 px (2px/mm)
    c = Canvas(340, 800, (226, 222, 212, 255))
    ink = (58, 54, 50, 255)
    red = (196, 74, 52, 255)
    c.text((170, 64), 'mikazuki', F(SERIF, 30), ink, spacing=2)
    c.line([(110, 92), (230, 92)], ink, 1.4)
    c.text((170, 112), 'オーブントースター', F(MARU_M, 15), ink)
    # temperature dial center at z+0.17 from bottom of 0.2 panel... panel spans z0+0.03..0.23 -> knob at 0.14 from bottom
    cy_t = 800 - 0.14 / 0.2 * 800 + 0
    dial_scale(c, 170, 300, 64, [(0, '80'), (0.25, '120'), (0.5, '160'), (0.75, '200'), (1, '250')], -135, 135, ink, F(MARU, 15), title='温度 ℃', tfont=F(MARU, 18))
    dial_scale(c, 170, 610, 64, [(0, '0'), (1 / 3, '5'), (2 / 3, '10'), (1, '15')], -135, 135, ink, F(MARU, 17), minor=4, title='タイマー 分', tfont=F(MARU, 18))
    c.circle((170, 730), 7, fill=(120, 40, 30, 255))
    c.text((205, 731), '電源', F(MARU_M, 14), ink)
    c.save('toaster_panel.png', grain=0.04)


def microwave_panel():
    c = Canvas(280, 760, (236, 234, 228, 255))
    ink = (60, 60, 62, 255)
    c.rrect((30, 40, 250, 130), 10, fill=(34, 40, 36, 255))
    c.text((140, 86), '8:30', F(MARU, 40), (150, 205, 170, 255))
    rows = [('あたため', 'スタート'), ('解凍', 'オート'), ('レンジ', 'グリル'), ('とりけし', '')]
    y = 190
    for a, b in rows:
        for i, s in enumerate((a, b)):
            if not s:
                continue
            x0 = 32 + i * 112
            c.rrect((x0, y, x0 + 104, y + 72), 14, fill=(244, 243, 239, 255), outline=(170, 168, 162, 255), w=2)
            c.text((x0 + 52, y + 37), s, F(MARU, 19 if len(s) < 4 else 16), ink)
        y += 96
    c.rrect((32, y + 10, 248, y + 90), 16, fill=(214, 112, 82, 255))
    c.text((140, y + 50), 'あたため スタート', F(MARU, 18), (255, 250, 244, 255))
    c.text((140, 720), 'ふわっと 600W', F(MARU_M, 15), (120, 118, 112, 255))
    c.save('microwave_panel.png', grain=0.03)


def microwave_door():
    # perforated shield seen through smoked glass (opaque texture: dark with faint dot lattice)
    w, h = 512, 384
    im = Image.new('RGB', (w, h), (18, 18, 20))
    d = ImageDraw.Draw(im)
    for yy in range(4, h, 7):
        off = 3 if (yy // 7) % 2 else 0
        for xx in range(4 + off, w, 7):
            d.ellipse([xx - 1.6, yy - 1.6, xx + 1.6, yy + 1.6], fill=(44, 44, 47))
    im = im.filter(ImageFilter.GaussianBlur(0.6))
    im.save(os.path.join(OUT, 'microwave_door.png'))
    print('decal microwave_door.png')


def stove_panel():
    # front fascia 0.64 x 0.16 m (2.5 px/mm => 1600 x 400)
    c = Canvas(1600, 400, (40, 40, 42, 255))
    ink = (214, 210, 200, 255)
    for cx in (175, 1425):
        c.circle((cx, 175), 86, outline=(90, 90, 92, 255), w=3)
        c.text((cx - 120, 90), '強', F(MARU, 30), (226, 120, 90, 255))
        c.text((cx + 120, 90), '弱', F(MARU, 30), ink)
        c.text((cx, 300), '点火 ・ 消火', F(MARU_M, 22), ink)
    c.text((800, 46), 'GRILL  グリル', F(MARU_M, 26), ink)
    c.text((800, 362), 'Si センサー  コンロ', F(MARU_M, 22), (150, 148, 140, 255))
    c.save('stove_panel.png', grain=0.03)


def hood_panel():
    c = Canvas(640, 120, (210, 210, 208, 255))
    ink = (70, 70, 72, 255)
    for i, s in enumerate(['照明', '弱', '中', '強', '切']):
        x = 70 + i * 125
        c.rrect((x - 46, 18, x + 46, 70), 12, fill=(232, 232, 230, 255), outline=(150, 150, 150, 255), w=2)
        c.text((x, 45), s, F(MARU, 26), ink)
        c.circle((x, 92), 5, fill=(110, 200, 140, 255) if s == '照明' else (160, 160, 160, 255))
    c.save('hood_panel.png', grain=0.02)


def fridge_panel():
    c = Canvas(300, 200, (236, 233, 226, 255))
    ink = (110, 106, 98, 255)
    for i, (s, j) in enumerate([('急冷', 'quick'), ('節電', 'eco'), ('製氷', 'ice')]):
        x = 55 + i * 95
        c.circle((x, 80), 26, outline=ink, w=2)
        c.text((x, 80), s, F(MARU, 17), ink)
        c.text((x, 128), j, F(SERIF, 14), ink)
    c.circle((150, 170), 4, fill=(80, 170, 210, 255))
    c.save('fridge_panel.png')


def fridge_logo():
    c = Canvas(400, 100, (205, 200, 190, 255))
    c.text((200, 52), 'mikazuki', F(SERIF, 54), (120, 116, 108, 255), spacing=3)
    c.save('fridge_logo.png')


def rice_panel():
    c = Canvas(480, 240, (246, 244, 238, 255))
    ink = (76, 72, 66, 255)
    c.rrect((150, 22, 330, 92), 10, fill=(196, 206, 186, 255))
    c.text((240, 58), '12:00', F(MARU, 36), (60, 70, 56, 255))
    for i, s in enumerate(['白米', '無洗米', '玄米', 'おかゆ']):
        c.text((60 + i * 120, 122), s, F(MARU_M, 18), ink)
    c.rrect((40, 150, 200, 214), 30, fill=(222, 106, 70, 255))
    c.text((120, 182), '炊飯', F(MARU, 26), (255, 248, 240, 255))
    c.rrect((280, 150, 440, 214), 30, fill=(236, 234, 228, 255), outline=(170, 166, 158, 255), w=2)
    c.text((360, 182), '保温/切', F(MARU, 22), ink)
    c.save('rice_panel.png', grain=0.02)


def gas_glass_top():
    # black glass top with a fine printed rim pattern around each burner (0.64 x 0.46 m)
    c = Canvas(1280, 920, (16, 16, 18, 255))
    ring = (52, 52, 56, 255)
    for cx in (320, 960):
        for k in range(48):
            a = k / 48 * math.tau
            c.circle((cx + math.cos(a) * 250, 470 + math.sin(a) * 250), 3.2, fill=ring)
    c.line([(40, 880), (1240, 880)], (44, 44, 48, 255), 2)
    c.save('gas_glass_top.png', grain=0.02)


if __name__ == '__main__':
    toaster_panel(); microwave_panel(); microwave_door(); stove_panel(); hood_panel()
    fridge_panel(); fridge_logo(); rice_panel(); gas_glass_top()
