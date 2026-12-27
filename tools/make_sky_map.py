"""The sky over the market is another earth, hanging upside down and a long way off: the real land between Mt Fuji and
Edo bay (tools/fetch_terrain.py), planted, farmed and lived in by hand here, photographed once from the street below.
This half draws the map: rivers, fields, woods, towns and the road between them.
    python3 tools/make_sky_map.py  ->  assets_src/sky/map.npz   (then tools/blender/build_sky.py)
You stand at the origin. +y is up the street and west over there; their north is your left. 1 unit = 3 km; heights are drawn
steeper than they are, the way Hokusai did it.
"""
import math, numpy as np
from scipy import ndimage as ndi
U, H, CURVE, STEEP = 3.0, 7.0, 110.0, 1.05; LAT, LON, N0 = 35.298, 139.235, 4.4; rng = np.random.default_rng(7); f32 = np.float32
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
D = np.load('assets_src/sky/height.npz'); G, KM = D['h'] / 1000, float(D['km']); N = len(G); px = 2 * KM / (N - 1)

# ---------------------------------------------------------------- what the land is, on the map (rows north to south, columns west to east)
def fbm(s, o=4, seed=0):
    """soft noise on the map, s = size of its largest patches in km"""
    r = np.random.default_rng(100 + seed); out = np.zeros((N, N), f32)
    for i in range(o):
        n = int(2 * KM / (s / 2 ** i)) + 4; a = r.standard_normal((n, n)).astype(f32); out += ndi.zoom(a, N / n, order=2, mode='reflect', grid_mode=True)[:N, :N] * 0.5 ** i
    return out / 1.15
# the mountain is drawn wider than it is: the map is stretched outwards around its peak
FE, FS = (138.7274 - LON) * 111.32 * math.cos(math.radians(LAT)), -(35.3606 - LAT) * 111.0; km = np.linspace(-KM, KM, N, dtype=f32); E_, S_ = np.meshgrid(km, km); fr = np.hypot(E_ - FE, S_ - FS); pull = 1 - 0.24 * np.exp(-(fr / 13) ** 2); G = ndi.map_coordinates(G, [(FS + (S_ - FS) * pull + KM) / px, (FE + (E_ - FE) * pull + KM) / px], order=1, mode='nearest').astype(f32); fr = fr * pull
sea = ndi.binary_opening(G <= 0.0012, iterations=2); lab, _ = ndi.label(sea); big = np.bincount(lab.ravel()); sea = (big[lab] > 900) & sea
g = ndi.gaussian_filter(G, 1.2); gy, gx = np.gradient(g, px); slope = np.hypot(gx, gy); flat = (slope < 0.004) & (g > 0.3) & (g < 1.6); lab, _ = ndi.label(ndi.binary_opening(flat, iterations=3)); big = np.bincount(lab.ravel()); lake = (big[lab] > 500) & (lab > 0)
water = sea | lake; shore = ndi.distance_transform_edt(~water) * px; deep = ndi.distance_transform_edt(water) * px
# rain runs down it for a while: where most of it passes there is a river
soft = ndi.gaussian_filter(G, 5); sy, sx = np.gradient(soft); P = np.stack([rng.uniform(5, N - 6, 160000), rng.uniform(5, N - 6, 160000)], -1); P = P[G[P[:, 0].astype(int), P[:, 1].astype(int)] > 0.15]; run = np.zeros((N, N), f32); v = np.zeros_like(P)
for k in range(700):
    i = P.astype(int); d = np.stack([sy[i[:, 0], i[:, 1]], sx[i[:, 0], i[:, 1]]], -1); v = v * 0.6 - d / (np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9) * 0.4; P = np.clip(P + v * 1.3, 3, N - 4); np.add.at(run, (i[:, 0], i[:, 1]), 1); live = ~sea[i[:, 0], i[:, 1]]; P, v = P[live], v[live]
run = ndi.gaussian_filter(run, 1.0); river = sm(run, 16, 34) * (g < 0.9) * ~water; print('land', run.max(), river.mean(), lake.sum(), flush=True)
hollow = g - ndi.gaussian_filter(G, 14)                                                                    # below its neighbours: a gully
plain = sm(slope, 0.075, 0.03) * (g < 0.75) * ~water; n1, n2, n3 = fbm(9, 5, 1), fbm(2.2, 4, 2), fbm(24, 4, 3); wood = np.clip(1 - plain * sm(n1 + 0.4 * n2, -0.9, 0.1), 0, 1) * ~water * sm(g + 0.10 * n2, 2.35, 1.75) * sm(shore, 0.15, 0.5) * (1 - river)
C3 = lambda *c: np.array(c, f32); col = np.empty((N, N, 3), f32); col[:] = C3(0.070, 0.115, 0.040)
def lay(c, m): global col; m = np.clip(m, 0, 1)[..., None].astype(f32); col = col * (1 - m) + np.asarray(c, f32) * m
lay(C3(0.030, 0.075, 0.045), sm(n1, -0.2, 1.2)); lay(C3(0.13, 0.12, 0.045), 0.6 * sm(n3 + 0.3 * n2, 0.5, 1.5))
# fields: every village lays its own grid; some are flooded and hold the sky
from scipy.spatial import cKDTree
seeds = rng.uniform(-KM, KM, (9000, 2)); w = np.flatnonzero(plain.ravel() > 0.02); q = np.stack([E_.ravel()[w], S_.ravel()[w]], -1); dd, near = cKDTree(seeds).query(q + 0.10 * np.stack([n2.ravel()[w], n1.ravel()[w]], -1), k=2, workers=4); a = rng.uniform(0, 3.14, 9000)[near[:, 0]]; u_, v_ = q[:, 0] * np.cos(a) + q[:, 1] * np.sin(a), -q[:, 0] * np.sin(a) + q[:, 1] * np.cos(a); cu, cv = u_ / 0.34, v_ / (0.55 + 0.35 * (near[:, 0] % 3)); h_ = np.abs(np.sin(np.floor(cu) * 127.1 + np.floor(cv) * 311.7 + near[:, 0] * 74.7) * 43758.5453) % 1
pal = np.array([[.20, .24, .060], [.12, .20, .050], [.33, .27, .085], [.085, .17, .055], [.26, .20, .075], [.10, .13, .12], [.10, .13, .12]], f32)[(h_ * 7).astype(int)]; edge = np.minimum(np.minimum(cu % 1, 1 - cu % 1) * 0.34, np.minimum(cv % 1, 1 - cv % 1) * 0.6); pal *= (0.45 + 0.55 * sm(edge, 0.012, 0.05))[:, None]; pal[(dd[:, 1] - dd[:, 0]) < 0.09] = (.17, .14, .085)
fld = np.zeros((N * N, 3), f32); fld[w] = pal; wetf = np.zeros(N * N, f32); wetf[w] = ((h_ * 7).astype(int) >= 5) & (edge > 0.03); fld = fld.reshape(N, N, 3); wetf = wetf.reshape(N, N) * (plain > 0.5) * (wood < 0.4) * (1 - river); lay(fld, plain * (1 - 0.85 * wood)); del fld, q, pal
rock = sm(g + 0.12 * n2, 1.35, 2.0); lay(C3(0.165, 0.125, 0.105), rock * 0.9); lay(C3(0.15, 0.12, 0.10), 0.8 * sm(slope, 0.62, 0.95) * ~water)
# the mountain itself: red scree, and snow that reaches down the gullies
fa = np.arctan2(S_ - FS, E_ - FE); fuji = sm(fr, 17, 11); rib = 0.5 * np.sin(fa * 23 + n2 * 1.2 + fr * 0.4) + 0.3 * np.sin(fa * 41 + n1 * 2) + 0.35 * np.sin(fa * 9 + 1.3); bare = fuji * sm(g + 0.10 * rib + 0.10 * n2, 1.05, 1.40); wood *= 1 - bare; lay(C3(0.17, 0.085, 0.080), bare); lay(C3(0.26, 0.10, 0.075), bare * sm(rib, 0.1, 0.7) * 0.7); G = G - fuji * 0.055 * np.abs(rib) * sm(g, 0.9, 2.0) * sm(fr, 0.25, 1.4)
snow = np.maximum(sm(g + 0.28 * n2 - hollow * 1.5, 2.55, 2.85), fuji * sm(g - 0.26 * rib + 0.08 * n2, 2.12, 2.32)); lay(C3(0.74, 0.76, 0.84), snow)
lay(C3(0.42, 0.34, 0.23), sm(shore, 0.42, 0.16) * ~water * (slope < 0.25)); lay(C3(0.012, 0.055, 0.075), water); lay(C3(0.035, 0.16, 0.17), water * sm(deep, 1.6, 0.0) * 0.8); lay(C3(0.55, 0.60, 0.60), water * sm(np.abs(deep - 0.16 - 0.05 * n2), 0.10, 0.02) * 0.8); lay(C3(0.03, 0.07, 0.08), np.maximum(river, wetf))

# ---------------------------------------------------------------- people: towns on the old Tokaido and in the valleys, and the road between them
TOWNS = dict(edo=(35.684, 139.774, 9, 900), shinagawa=(35.617, 139.739, 3, 160), kawasaki=(35.531, 139.703, 2.2, 90), kanagawa=(35.477, 139.632, 2.4, 110), totsuka=(35.40, 139.53, 1.8, 70), fujisawa=(35.345, 139.487, 2.2, 110), hiratsuka=(35.330, 139.345, 2.6, 170), oiso=(35.310, 139.26, 1.6, 70), odawara=(35.262, 139.160, 2.8, 230), hakone=(35.232, 139.10, 1.0, 40), hatano=(35.375, 139.22, 2.0, 90), gotemba=(35.31, 138.935, 2.4, 110), mishima=(35.119, 138.915, 2.2, 120), numazu=(35.10, 138.864, 2.2, 120), yoshiwara=(35.16, 138.69, 2.6, 150), kamakura=(35.325, 139.553, 1.8, 120), yoshida=(35.49, 138.80, 2.4, 130), hachioji=(35.66, 139.32, 2.6, 130), atsugi=(35.44, 139.365, 2.0, 100), ito=(34.97, 139.10, 1.4, 60), atami=(35.10, 139.075, 1.0, 40), kofu=(35.66, 138.57, 3.4, 180), sagami=(35.40, 139.43, 2.2, 80), matsuda=(35.345, 139.14, 1.6, 70))
ROAD = 'edo shinagawa kawasaki kanagawa totsuka fujisawa hiratsuka oiso odawara hakone mishima numazu yoshiwara'.split(); ROAD2 = 'odawara matsuda gotemba yoshida kofu'.split(); ROAD3 = 'hiratsuka hatano matsuda'.split()
toKM = lambda la, lo: ((lo - LON) * 111.32 * math.cos(math.radians(LAT)), -(la - LAT) * 111.0)
at = lambda A_, e, s, o=1: ndi.map_coordinates(A_, [(np.asarray(s) + KM) / px, (np.asarray(e) + KM) / px], order=o, mode='nearest')
homes, lamps = [], []
for k, (la, lo, r, n) in TOWNS.items(): c = toKM(la, lo); q = np.array(c) + rng.standard_normal((n * 3, 2)) * r * 0.48; q = q[(at(shore, q[:, 0], q[:, 1]) > 0.35) & (at(slope, q[:, 0], q[:, 1]) < 0.16) & (at(river, q[:, 0], q[:, 1]) < 0.2)][:n]; homes.append(q)
q = rng.uniform(-85, 85, (60000, 2)); ok = (at(plain, q[:, 0], q[:, 1]) > 0.6) & (at(shore, q[:, 0], q[:, 1]) > 0.4) & (np.abs(at(n2, q[:, 0], q[:, 1]) - 0.7) < 0.25); homes.append(q[ok][:5200]); homes = np.concatenate(homes)
keepH = []; T = cKDTree(homes)
gone = set()
for i, j in T.query_pairs(0.20): gone.add(max(i, j)) if i not in gone else None
homes = homes[[i for i in range(len(homes)) if i not in gone]]; lamps.append(homes[rng.random(len(homes)) < 0.55] + 0.05)
for R_ in (ROAD, ROAD2, ROAD3):
    P_ = np.array([toKM(*TOWNS[k][:2]) for k in R_]); u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P_, axis=0), axis=1))]; t = np.arange(0, u[-1], 0.05); L = np.stack([np.interp(t, u, P_[:, i]) for i in (0, 1)], -1); L += 0.9 * np.stack([ndi.gaussian_filter1d(rng.standard_normal(len(t)), 34) * 6, ndi.gaussian_filter1d(rng.standard_normal(len(t)), 34) * 6], -1); L = L[(at(shore, L[:, 0], L[:, 1]) > 0.2)]; i, j = ((L[:, 1] + KM) / px).round().astype(int), ((L[:, 0] + KM) / px).round().astype(int); m = np.zeros((N, N), f32); m[i, j] = 1; m = ndi.gaussian_filter(m, 1.3); lay(C3(0.40, 0.31, 0.20), sm(m, 0.10, 0.22)); wood *= 1 - sm(m, 0.02, 0.12); lamps.append(L[::9])
lamps = np.concatenate(lamps); glow = np.zeros((N, N), f32); np.add.at(glow, (((lamps[:, 1] + KM) / px).round().astype(int).clip(0, N - 1), ((lamps[:, 0] + KM) / px).round().astype(int).clip(0, N - 1)), 1); glow = ndi.gaussian_filter(glow, 2.2) * 9 + ndi.gaussian_filter(glow, 9) * 26; wood *= 1 - sm(ndi.gaussian_filter((glow > 0.3).astype(f32), 1.5), 0.2, 0.8) * 0.8
print('homes', len(homes), 'lamps', len(lamps), flush=True)
G = G * (1 + 0.02 * sm(fr, 24, 5) * sm(g, 0.4, 2.6))                                      # and it is the tallest thing up there by a long way
f16 = np.float16; np.savez('assets_src/sky/map.npz', G=G.astype(f32), g=g.astype(f16), col=col.astype(f16), wet=np.maximum(water, 0.85 * np.maximum(river, wetf)).astype(f16), sea=sea.astype(f16), water=water.astype(f16), glow=glow.astype(f16), snow=snow.astype(f16), wood=wood.astype(f16), shore=shore.astype(f16), deep=deep.astype(f16), n1=n1.astype(f16), n2=n2.astype(f16), n3=n3.astype(f16), homes=homes, lamps=lamps, km=KM)
if __name__ == '__main__': from PIL import Image; Image.fromarray((np.clip(col[1200:3600, 900:3300], 0, 1) ** 0.45 * 255).astype(np.uint8)).save('assets_src/sky/map.png')
