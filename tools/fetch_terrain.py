"""Heights of the real country between Mt Fuji and Tokyo Bay, for the earth that hangs over the market.
Source: AWS Terrain Tiles, terrarium PNGs (SRTM, GMTED2010, ETOPO1 and others, public data; see docs/NOTES.md).
    python3 tools/fetch_terrain.py  ->  assets_src/sky/height.npz
"""
import io, math, os, sys, numpy as np, urllib.request, concurrent.futures as cf
from PIL import Image
Z, LAT, LON, KM = 11, 35.298, 139.235, 150        # you stand under Odawara
n = 2 ** Z; tx = lambda lon: (lon + 180) / 360 * n; ty = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
dlat, dlon = KM / 111.0, KM / (111.32 * math.cos(math.radians(LAT))); x0, x1, y0, y1 = int(tx(LON - dlon)), int(tx(LON + dlon)), int(ty(LAT + dlat)), int(ty(LAT - dlat))
def get(q):
    x, y = q
    for k in range(4):
        try: return q, np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', timeout=30).read())).convert('RGB'), np.float32)
        except Exception as e: err = e
    raise err
H = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
with cf.ThreadPoolExecutor(24) as ex:
    for (x, y), a in ex.map(get, [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]): H[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
# onto a flat kilometre grid around the spot: row = north to south, column = west to east
from scipy.ndimage import map_coordinates
N = 4800; k = np.linspace(-KM, KM, N, dtype=np.float32); lat = LAT - k / 111.0; lon = LON + k / (111.32 * math.cos(math.radians(LAT)))
r = np.array([(ty(a) - y0) * 256 - 0.5 for a in lat]); c = np.array([(tx(a) - x0) * 256 - 0.5 for a in lon]); G = map_coordinates(H, np.meshgrid(r, c, indexing='ij'), order=1, mode='nearest').astype(np.float32)
np.savez_compressed('assets_src/sky/height.npz', h=G, km=KM); print(G.shape, G.min(), G.max())
im = np.clip(G / 2500, 0, 1) * 200 + 40; im[G <= 0] = 0; Image.fromarray(im.astype(np.uint8)).resize((900, 900)).save(sys.argv[1] if len(sys.argv) > 1 else 'assets_src/sky/height.png')
