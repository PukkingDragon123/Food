"""The four surfaces you spend the whole game looking at, at full size (Poly Haven scans, CC0; fetched to assets_src/hires):
old cupboard boards, the prep table, the kitchen floor, and hand-trowelled wall plaster.
  hero_<name>_c.webp  colour      hero_<name>_n.webp  normal x, normal y, roughness        usage: python3 tools/make_hero_textures.py"""
import cv2, numpy as np, os
from concurrent.futures import ThreadPoolExecutor
R = os.path.join(os.path.dirname(__file__), '..'); S = R + '/assets_src/hires/'; O = R + '/public/assets/surf/'; f32 = np.float32
rd = lambda n, k: cv2.imread(f'{S}{n}_{k}.jpg').astype(f32) / 255                     # BGR
lin = lambda x: np.maximum(x, 0) ** 2.2; srgb = lambda x: np.clip(x, 0, 1) ** (1 / 2.2)
def wide(a, s):
    h, w = a.shape[:2]; m = cv2.resize(a, (w // 8, h // 8), interpolation=cv2.INTER_AREA); p = 64
    m = cv2.GaussianBlur(np.pad(m, [(p, p), (p, p)] + [(0, 0)] * (m.ndim - 2), mode='wrap'), (0, 0), s / 8); return cv2.resize(m, None, fx=8, fy=8)[p * 8:-p * 8, p * 8:-p * 8]
def tone(c, mean, k, chroma, flat=0.6, s=260):
    """lay a scan around a colour: k contrast, chroma how much of the scan's own hue wanders stay, flat how far big blotches are levelled"""
    L = lin(c); y = L @ np.array([.0722, .7152, .2126], f32); y /= y.mean(); y = y / np.maximum(wide(y, s), .05) ** flat; y /= y.mean()
    hue = L / np.maximum(L.sum(-1, keepdims=True), 1e-4); hue = hue / hue.mean((0, 1)); m = lin(np.array(mean[::-1], f32) / 255)
    dark = np.clip(1 - y, 0, 1)[..., None] * np.array([-.10, .0, .10], f32) * .6                       # creases go warm, not grey
    out = m * np.clip(y, .03, 4)[..., None] ** k * (1 + (np.clip(hue, .5, 1.8) - 1) * chroma) * (1 + dark); return out / (out.mean((0, 1)) / m) ** .7
def pack(name, c, n, r, q=84):
    cv2.imwrite(f'{O}hero_{name}_c.webp', (srgb(c) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
    cv2.imwrite(f'{O}hero_{name}_n.webp', (np.clip(np.dstack([r, n[..., 1], n[..., 2]]), 0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q]); print(name, c.shape, [os.path.getsize(f'{O}hero_{name}_{k}.webp') >> 10 for k in 'cn'], flush=True)
def boards():
    n = 'wood_cabinet_worn_long'; pack('boards', tone(rd(n, 'diff'), (138, 96, 62), .72, .26), rd(n, 'nor'), rd(n, 'rough')[..., 0])
def table():                                              # the same boards, scrubbed and oiled for forty years: paler, closer, no nails
    n = 'wood_cabinet_worn_long'; h = 1024; c, r, nn = rd(n, 'diff'), rd(n, 'rough')[..., 0], rd(n, 'nor'); c = tone(c, (182, 134, 88), .46, .18, .85, 120); d = nn - np.array([1, .5, .5], f32)
    def cut(a, h=768, b=72):                              # leave the row of nails out and close the seam
        t = a[:h].copy(); k = np.linspace(0, 1, b)[:, None, None] if a.ndim == 3 else np.linspace(0, 1, b)[:, None]; t[:b] = a[h:h + b] * (1 - k) + a[:b] * k; return cv2.resize(t, (2048, 1024), interpolation=cv2.INTER_CUBIC)
    pack('table', cut(c), cut(np.array([1, .5, .5], f32) + d * .55), cut(np.clip(r * .7 + .14, 0, 1)))
def floor():
    n = 'old_wooden_floor_03'; pack('floor', tone(rd(n, 'diff'), (152, 104, 68), .95, .35, .3), rd(n, 'nor'), np.clip(rd(n, 'rough')[..., 0], 0, 1))
def plaster():                                            # clay with chopped straw in it, spread in arcs; colour is a ratio around the wall's own tint
    n = 'patterned_clay_plaster'; c = rd(n, 'diff'); L = lin(c); y = L @ np.array([.0722, .7152, .2126], f32); y = y / np.maximum(wide(y, 200), .02); g = np.random.default_rng(7); N = y.shape[0]
    straw = np.zeros((N, N), f32); dark = np.zeros((N, N), f32)
    for i in range(1500):
        x, z = g.uniform(0, N, 2); a = g.uniform(0, np.pi); l = g.uniform(7, 34); b = g.normal(0, .5); pts = np.array([[x + np.cos(a + b * t) * l * t, z + np.sin(a + b * t) * l * t] for t in np.linspace(-1, 1, 7)])
        for ox in (-N, 0, N):
            for oz in (-N, 0, N):
                if -60 < x + ox < N + 60 and -60 < z + oz < N + 60: cv2.polylines(straw if g.random() < .72 else dark, [np.int32((pts + [ox, oz]) * 16)], False, float(g.uniform(.35, 1)), 1 if g.random() < .7 else 2, cv2.LINE_AA, 4)
    straw = cv2.GaussianBlur(straw, (0, 0), .55); dark = cv2.GaussianBlur(dark, (0, 0), .55); y = np.clip(y, .4, 1.7) ** .55
    k = y[..., None] * (1 + straw[..., None] * np.array([-.02, .13, .20], f32)) * (1 - dark[..., None] * np.array([.34, .27, .20], f32)); m = np.clip(k * .4, 0, 1)
    nor = rd(n, 'nor'); fine = np.dstack([np.zeros((N, N), f32), cv2.Sobel(straw, cv2.CV_32F, 0, 1) * .35, -cv2.Sobel(straw, cv2.CV_32F, 1, 0) * .35]); d = nor - np.array([1, .5, .5], f32); d /= 1
    pack('plaster', m, np.array([1, .5, .5], f32) + d * .9 + fine, np.clip(.82 + (rd(n, 'rough')[..., 0] - .6) * .4, 0, 1))
if __name__ == '__main__':
    with ThreadPoolExecutor(4) as ex: [f.result() for f in [ex.submit(j) for j in (boards, table, floor, plaster)]]
    I = [cv2.resize(cv2.imread(f'{O}hero_{n}_c.webp')[:1024, :1024], (560, 560), interpolation=cv2.INTER_AREA) for n in ('boards', 'table', 'floor', 'plaster')]; cv2.imwrite(os.environ.get('SHEET', '/tmp/hero.jpg'), np.vstack([np.hstack(I[:2]), np.hstack(I[2:])]), [1, 90])
