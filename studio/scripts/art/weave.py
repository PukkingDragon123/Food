"""The relief of real cloth, knit, straw, wood and paper from Poly Haven's scans (CC0), as small grey tiles: light is high, dark is deep. The mascot, his clothes and the little ones wear these. python3 scripts/art/weave.py <cache dir> -> art/cloth/*.webp"""
import sys, os, json, urllib.request as U, numpy as np
from PIL import Image, ImageFilter
C = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../art/cloth'); os.makedirs(OUT, exist_ok=True)
def get(u, f):
    if not os.path.exists(f): open(f, 'wb').write(U.urlopen(U.Request(u, headers={'User-Agent': 'CrumbcraftStudio/1.0'}), timeout=60).read())
    return f
def scan(k, n): j = json.load(open(get(f'https://api.polyhaven.com/files/{k}', f'{C}/{k}.json'))); return np.asarray(Image.open(get(j[n]['1k']['jpg']['url'], f'{C}/{k}_{n}.jpg')).convert('RGB' if n == 'nor_gl' else 'L').resize((1024, 1024)), float) / 255
def level(x, r):
    """Takes the large clouds out, so a repeat does not show."""
    n = x.shape[0]; t = np.tile(x, (3, 3)); lo, hi = t.min(), t.max(); im = Image.fromarray(((t - lo) / (hi - lo) * 255).astype('uint8')); b = np.asarray(im.filter(ImageFilter.GaussianBlur(r)), float)[n:2 * n, n:2 * n] / 255 * (hi - lo) + lo; return x - b
def height(n):
    """The surface whose slopes the scan's normals are."""
    a = n * 2 - 1; z = np.maximum(a[..., 2], .2); gx, gy = -a[..., 0] / z, a[..., 1] / z; N = gx.shape[0]; fx, fy = np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N)); d = (2j * np.pi * fx) ** 2 + (2j * np.pi * fy) ** 2; d[0, 0] = 1; h = np.fft.ifft2((2j * np.pi * fx * np.fft.fft2(gx) + 2j * np.pi * fy * np.fft.fft2(gy)) / d).real; return h - h.mean()
unit = lambda x: x / (x.std() + 1e-9)
def tile(name, k, r, tone=.35, crop=1.0, gain=.17, size=512, q=88):
    h = unit(level(height(scan(k, 'nor_gl')), r)); d = unit(level(scan(k, 'Diffuse'), r)); a = unit(level(scan(k, 'AO'), r)) if 'AO' in json.load(open(f'{C}/{k}.json')) else 0
    x = unit(h + tone * d + .3 * a); im = Image.fromarray((np.clip(.5 + x * gain, 0, 1) * 255).astype('uint8'))
    im = im.resize((size, size), Image.LANCZOS); im.save(f'{OUT}/{name}.webp', quality=q, method=6); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
tile('cotton', 'rough_linen', 30, .5); tile('felt', 'caban', 40, .3); tile('fleece', 'polar_fleece', 60, .4); tile('knit', 'knitted_fleece', 30, .5); tile('straw', 'hessian_230', 40, .4, gain=.2); tile('teddy', 'curly_teddy_natural', 90, .5); tile('boucle', 'wool_boucle', 40, 0); tile('reed', 'tatami_mat_borderless', 40, .5)
g = level(scan('oak_veneer_01', 'Diffuse'), 120); Image.fromarray((np.clip(.5 + unit(g) * .15, 0, 1) * 255).astype('uint8')).resize((512, 512), Image.LANCZOS).save(f'{OUT}/wood.webp', quality=88, method=6)
p = np.asarray(Image.open(os.path.join(OUT, '../skin/card.webp')).convert('L').resize((512, 512), Image.LANCZOS), float) / 255; Image.fromarray((np.clip(.5 + unit(p - p.mean()) * .13, 0, 1) * 255).astype('uint8')).save(f'{OUT}/paper.webp', quality=88, method=6)
open(f'{OUT}/CREDITS.txt', 'w').write('Relief of cloth, straw and wood from Poly Haven, CC0: rough_linen, caban, polar_fleece, knitted_fleece, hessian_230, curly_teddy_natural, wool_boucle, tatami_mat_borderless, oak_veneer_01 (https://polyhaven.com).\n')
