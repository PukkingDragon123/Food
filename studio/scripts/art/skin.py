"""The studio's matte skin: cloth, wood and paper from Poly Haven's scans (CC0), lit flat so nothing shines, and what is sewn onto them. python3 scripts/art/skin.py <cache dir> -> art/skin/*.webp"""
import sys, os, json, math, urllib.request as U, numpy as np
from PIL import Image, ImageFilter
C = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '../../art/skin'); os.makedirs(OUT, exist_ok=True); os.makedirs(C, exist_ok=True); R = np.random.default_rng(7)
def get(u, f):
    if not os.path.exists(f): open(f, 'wb').write(U.urlopen(U.Request(u, headers={'User-Agent': 'CrumbcraftStudio/1.0'}), timeout=60).read())
    return f
def scan(k):
    j = json.load(open(get(f'https://api.polyhaven.com/files/{k}', f'{C}/{k}.json'))); m = lambda *n: next((get(j[x]['1k']['jpg']['url'], f'{C}/{k}_{x}.jpg') for x in n if x in j), None)
    d = np.asarray(Image.open(m('Diffuse')).convert('RGB').resize((1024, 1024)), float) / 255; n = np.asarray(Image.open(m('nor_gl')).convert('RGB').resize((1024, 1024)), float) / 127.5 - 1; a = m('AO'); a = np.asarray(Image.open(a).convert('L').resize((1024, 1024)), float) / 255 if a else np.ones((1024, 1024)); return d, n, a
L = np.array([-.42, .56, .72]); L /= np.linalg.norm(L)
def relief(n, k): m = n.copy(); m[..., :2] *= k; m /= np.linalg.norm(m, axis=2, keepdims=True) + 1e-6; return np.clip(m @ L, 0, 2) / L[2]
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
def save(name, a, q=84, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')); im = im.resize((size, size), Image.LANCZOS) if size else im; im.save(f'{OUT}/{name}.webp', quality=q, method=6); print(name, im.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
def flat(x, r=90):  # takes the large light and dark clouds out, so a repeat does not show
    im = Image.fromarray((np.clip(x, 0, 1) * 255).astype('uint8')); w = np.asarray(im); t = np.tile(w, (3, 3) + (1,) * (w.ndim - 2)); b = np.asarray(Image.fromarray(t).filter(ImageFilter.GaussianBlur(r)), float)[1024:2048, 1024:2048] / 255; return x - b + b.mean((0, 1))
def cloth(k, name, colors, bump, grain=1.0):
    d, n, a = scan(k); g = d.mean(2); g = flat(g); g = g / g.mean(); s = relief(n, bump) * a ** 1.4; s = s / s.mean(); t = (g ** grain) * s
    for c, h in colors.items(): save(f'{name}_{c}', hexa(h)[None, None] * (t[..., None] ** 1.0), 82, 640)
def wood(k, name, tint, mix, bump, dark=1.0, gamma=1.0):
    d, n, a = scan(k); d = flat(d, 160); g = d.mean(2, keepdims=True); g = (g / g.mean()) ** gamma; s = (relief(n, bump) * a ** 1.5)[..., None]; c = hexa(tint)[None, None] * g; save(name, (d * (1 - mix) + c * mix) * (s / s.mean()) * dark, 84, 896)
# ---- paper with long fibres in it, as it is made by hand
def paper(name, h, amount=1.0, seed=3):
    r = np.random.default_rng(seed); N = 768; base = np.zeros((N, N)); 
    for o, w in ((3, .012), (9, .016), (40, .014)): x = r.normal(size=(N, N)); t = np.tile(x, (3, 3)); f = np.fft.rfft2(x); ky, kx = np.meshgrid(np.fft.fftfreq(N), np.fft.rfftfreq(N), indexing='ij'); f *= np.exp(-2 * (math.pi * o) ** 2 * (kx ** 2 + ky ** 2)); y = np.fft.irfft2(f, (N, N)); base += w * y / y.std()
    ink = np.zeros((N, N))
    for i in range(int(330 * amount)):
        x, y, a, l, c, w = r.uniform(0, N), r.uniform(0, N), r.uniform(0, 6.3), r.uniform(24, 130), r.normal(0, .022), r.uniform(.5, 1.25); up = 1 if r.random() < .55 else -1; v = r.uniform(.035, .11) * up; k = np.arange(0, l, .5); a = a + np.cumsum(np.full(len(k), c * .5) + r.normal(0, .012, len(k))); X = x + np.cumsum(np.cos(a)) * .5; Y = y + np.cumsum(np.sin(a)) * .5; fade = np.sin(np.linspace(0, math.pi, len(k))) ** .5
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1): px, py = (X + dx).astype(int) % N, (Y + dy).astype(int) % N; e = np.exp(-((X + dx - (X + dx).astype(int)) ** 2 + dx * dx + dy * dy) / (w * w)); np.add.at(ink, (py, px), v * .5 * e * fade)
    for i in range(int(46 * amount)): x, y, s = r.integers(0, N), r.integers(0, N), r.uniform(.8, 1.9); yy, xx = np.ogrid[-4:5, -4:5]; m = np.exp(-(xx ** 2 + (yy * r.uniform(.6, 1.6)) ** 2) / s ** 2) * r.uniform(-.26, -.10); ink[np.ix_((np.arange(y - 4, y + 5)) % N, (np.arange(x - 4, x + 5)) % N)] += m
    gx = np.roll(ink, 1, 1) - np.roll(ink, -1, 1) + np.roll(ink, 1, 0) - np.roll(ink, -1, 0); t = 1 + base + ink * .8 + gx * .35; save(name, hexa(h)[None, None] * t[..., None] * (1 + (ink[..., None] < -.03) * np.array([0, -.02, -.07])), 86)
# ---- a row of stitches as a nine-slice: corners 24, a middle of three stitches, everything three times as fine
def stitches(name, h, sh=.55):
    q, K = 3, 3; N = 96 * q * K; P, ins, r = 16., 6.4, 8.; W = 96.; path = []
    def corner(): 
        a = [(24., ins)]; s = 24 - ins - r; arc = r * math.pi / 2; tot = 2 * s + arc
        def at(t): 
            if t < s: return (24 - t, ins, math.pi)
            if t < s + arc: f = (t - s) / r; return (ins + r - math.sin(f) * r, ins + r - math.cos(f) * r, math.pi - f)
            return (ins, ins + r + (t - s - arc), math.pi / 2)
        return tot, at
    tot, at = corner(); n = round(tot / P); cs = [at((i + .5) * tot / n) for i in range(n)]; pts = []
    for x, y, a in cs: pts += [(x, y, a), (W - x, y, math.pi - a), (x, W - y, -a), (W - x, W - y, a + math.pi)]
    for i in range(3): c = 24 + P * (i + .5); pts += [(c, ins, 0), (c, W - ins, 0), (ins, c, math.pi / 2), (W - ins, c, math.pi / 2)]
    yy, xx = np.mgrid[0:N, 0:N] / (q * K); col = np.zeros((N, N)); al = np.zeros((N, N)); hole = np.zeros((N, N)); hl, hw = 4.9, 1.45
    for x, y, a in pts:
        u = (xx - x) * math.cos(a) + (yy - y) * math.sin(a); v = -(xx - x) * math.sin(a) + (yy - y) * math.cos(a); w = hw * np.sqrt(np.clip(1 - (np.abs(u) / hl) ** 3.4, 0, 1)); m = np.abs(v) < w; vv = np.where(m, v / np.maximum(w, 1e-3), 0); nz = np.sqrt(1 - np.clip(vv, -1, 1) ** 2); nx, ny = -math.sin(a) * vv, math.cos(a) * vv; s = .62 + .40 * np.clip(nx * -.5 - ny * .62 + nz * .62, 0, 1.2); tw = .86 + .14 * np.sin((u * 1.25 + v * 1.5) * 3.4); end = .72 + .28 * np.clip((hl - np.abs(u)) / 1.7, 0, 1); col = np.where(m, s * tw * end, col); al = np.where(m, 1., al)
        for e in (-1, 1): hole += np.exp(-(((u - e * (hl + .5)) / 1.15) ** 2 + (v / 1.25) ** 2))
        hole += .5 * np.exp(-((u / (hl + .6)) ** 6 + ((v - .9) / 2.) ** 2))
    hole = np.clip(hole, 0, 1) * sh; rgb = hexa(h)[None, None] * col[..., None] * 1.12; A = al + (1 - al) * hole; RGB = np.where(al[..., None] > 0, rgb, np.array([.09, .035, .015])); im = Image.fromarray((np.clip(np.dstack([RGB * A[..., None], A]), 0, 1) * 255).astype('uint8'), 'RGBA').resize((288, 288), Image.BOX); p = np.asarray(im, float) / 255; p[..., :3] = np.divide(p[..., :3], p[..., 3:], out=np.zeros_like(p[..., :3]), where=p[..., 3:] > .003); Image.fromarray((np.clip(p, 0, 1) * 255).astype('uint8'), 'RGBA').save(f'{OUT}/{name}.webp', quality=92, method=6); print(name)
# ---- twine for the scroll bars, one twist high
def twine(name, h, w=36, t=48):
    y, x = np.mgrid[0:t * 4, 0:w * 4] / 4.; v = (x - w / 2) / (w / 2 - 2); m = np.abs(v) < 1; nz = np.sqrt(np.clip(1 - v * v, 0, 1)); ph = (y / t + v * .42) * 2; f = ph - np.floor(ph); st = np.sin(f * math.pi) ** .6; fib = .93 + .07 * np.sin((y * 1.0 + x * 2.2) * 1.7); s = (.40 + .60 * st) * (.62 + .38 * nz) * fib; im = np.dstack([hexa(h)[None, None] * s[..., None], m * 1.]); Image.fromarray((np.clip(im, 0, 1) * 255).astype('uint8'), 'RGBA').resize((w, t), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=92, method=6); print(name)
cloth('terry_cloth', 'felt', dict(red='#a5382a', green='#55703a', blue='#39577f', honey='#c98a30', plum='#6f4060', ink='#3a261a'), .85)
cloth('rough_linen', 'linen', dict(flax='#dcc49a', cream='#f1e3c6', brown='#7b5636', night='#2b1a10'), .9, 1.2)
cloth('hessian_230', 'burlap', dict(flax='#c6a673'), .9)
wood('oak_veneer_01', 'oak', '#d3aa74', .62, 1.5, 1.0, 1.55); wood('stained_pine', 'walnut', '#4d2f1c', .80, .85, 1.0, 1.15); wood('wood_table_worn', 'bench', '#5a3a24', .7, 1.2, 1.0, 1.25)
paper('card', '#fbf3df', 1.0); paper('note', '#ffffff', .55, 5); stitches('stitch_cream', '#f6e7c8'); stitches('stitch_brown', '#6a4022', .38); stitches('stitch_honey', '#e9b45a'); twine('twine', '#c79a5c')
open(f'{OUT}/CREDITS.txt', 'w').write('Cloth and wood from Poly Haven, CC0: terry_cloth, rough_linen, hessian_230, oak_veneer_01, stained_pine, wood_table_worn (https://polyhaven.com).\n')
