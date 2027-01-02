"""The pin board's cork, from ambientCG's Cork004 (CC0), lit flat and a little lighter so that pictures stand on it. python3 scripts/art/cork.py <folder with the 1K JPGs> -> art/skin/cork.webp"""
import sys, os, numpy as np
from PIL import Image, ImageFilter
D = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '../../art/skin/cork.webp'); g = lambda n, m: np.asarray(Image.open(f'{D}/Cork004_1K-JPG_{n}.jpg').convert(m).resize((1024, 1024)), float) / 255
d, n = g('Color', 'RGB'), g('NormalGL', 'RGB') * 2 - 1; L = np.array([-.42, .56, .72]); L /= np.linalg.norm(L); s = np.clip(n @ L, 0, 2) / L[2]
t = np.tile((d * 255).astype('uint8'), (3, 3, 1)); b = np.asarray(Image.fromarray(t).filter(ImageFilter.GaussianBlur(110)), float)[1024:2048, 1024:2048] / 255; d = d - b + b.mean((0, 1))      # no large clouds, so that the repeat does not show
k = d.mean(2, keepdims=True); d = d * .72 + k * np.array([1.24, .98, .70]) * .28; d = d.mean((0, 1)) + (d - d.mean((0, 1))) * .8; d = d * (.55 + .45 * (s / s.mean())[..., None]); d = d / d.mean((0, 1)) * np.array([.735, .560, .375])
im = Image.fromarray((np.clip(d, 0, 1) * 255).astype('uint8')).resize((896, 896), Image.LANCZOS); im.save(OUT, quality=80, method=6); print(im.size, os.path.getsize(OUT) // 1024, 'KB')
