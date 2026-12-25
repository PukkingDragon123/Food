"""Shared scene surfaces (ambientCG, Poly Haven; all CC0) packed as vertical strips for a texture array.
  srf_a.webp = colour around each layer's mean (sRGB)     srf_n.webp = normal x, normal y, roughness
  srf_h.webp = height (grey).   usage: python3 tools/make_surface_textures.py <dl_surf dir>"""
import sys, os, glob, json, numpy as np, cv2
D = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '..', 'public/assets/surf'); os.makedirs(OUT, exist_ok=True); N = 1024
# name: source, how much of its own hue survives, contrast of colour
L = [('plaster', 'clay_plaster', .5, .55), ('paint', 'PaintedWood003', .0, .9), ('enamel', 'green_metal_rust', .1, .9), ('metal', 'Metal009', .0, .8),
     ('cloth', 'Fabric066', .4, 1.0), ('wash', 'PaintedPlaster001', .0, 1.0), ('smudge', 'SurfaceImperfections019', 0, .0), ('grain', 'fine_grained_wood', .5, 1.0)]
def find(src, *keys):
    for k in keys:
        f = glob.glob(f'{D}/{src}/*{k}*.jpg') + glob.glob(f'{D}/textures/{src}/{k}.jpg') + glob.glob(f'{D}/textures/{src}/{k}.png')
        f = [x for x in f if 'NormalDX' not in x]
        if f: return cv2.resize(cv2.imread(f[0]), (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
def wb(a, s):                                                # wide wrapping blur, done on a 1/8 copy
    m = cv2.resize(a, (N // 8, N // 8), interpolation=cv2.INTER_AREA); p = 64
    m = cv2.GaussianBlur(np.pad(m, [(p, p), (p, p)] + [(0, 0)] * (m.ndim - 2), mode='wrap'), (0, 0), s / 8)
    return cv2.resize(m, None, fx=8, fy=8, interpolation=cv2.INTER_LINEAR)[p * 8:-p * 8, p * 8:-p * 8]
def layer(x):
    name, src, chroma, k = x
    c = find(src, '_Color', 'diff'); n = find(src, 'NormalGL', 'nor'); r = find(src, '_Roughness', 'rough'); h = find(src, '_Displacement', 'disp')
    if n is None: n = np.dstack([np.ones((N, N)), np.full((N, N), .5), np.full((N, N), .5)]).astype(np.float32)
    if c is None: c = np.full((N, N, 3), .5, np.float32)
    lin = np.maximum(c, .004) ** 2.2; m = lin.mean((0, 1)); y = lin @ np.array([.0722, .7152, .2126], np.float32); y = np.dstack([y / y.mean()] * 3)
    ratio = y * (1 - chroma) + lin / m * chroma
    ratio /= np.maximum(wb(ratio.astype(np.float32), 180), .05)                     # no big blotches: those would repeat
    ratio = np.clip(ratio, .12, 3.2) ** k
    a = np.clip(ratio * .4, 0, 1) ** (1 / 2.2)
    if h is None: h = np.dstack([1 - r[..., 0]] * 3)
    g = h[..., 0]; g = g - wb(g, 120); g = np.clip((g - np.percentile(g, 1)) / (np.percentile(g, 99) - np.percentile(g, 1) + 1e-6), 0, 1)
    rr = r[..., 0]; rr = np.clip((rr - rr.mean()) / (rr.std() * 6 + 1e-6) + .5, 0, 1)
    return a, np.dstack([rr, n[..., 1], n[..., 2]]), g
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(4) as ex: A, B, H = zip(*ex.map(layer, L))
u8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8); q = [cv2.IMWRITE_WEBP_QUALITY, 88]
cv2.imwrite(f'{OUT}/srf_a.webp', u8(np.vstack(A)), q); cv2.imwrite(f'{OUT}/srf_n.webp', u8(np.vstack(B)), q); cv2.imwrite(f'{OUT}/srf_h.webp', u8(np.vstack(H)), q)
json.dump({'layers': [x[0] for x in L]}, open(f'{OUT}/layers.json', 'w'))
s = [cv2.resize(u8(x), (320, 320)) for x in A]; t = [cv2.resize(u8(x), (320, 320)) for x in B]
cv2.imwrite(f'{D}/../src_search/srf.jpg', np.vstack([np.hstack(s[:4]), np.hstack(s[4:]), np.hstack(t[:4]), np.hstack(t[4:])]))
print({f: os.path.getsize(f'{OUT}/{f}') >> 10 for f in os.listdir(OUT)})
