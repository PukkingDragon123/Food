"""Seamless food surfaces from licensed scans (ambientCG CC0, Sketchfab CC-BY; see CREDITS).
Image quilting (Efros-Freeman, toroidal, min-cut seams) over the clean parts of each scan, so real crust, crumb and
cream tile without a visible repeat. Writes public/assets/food/{alb,nrm}.webp: vertical strips, one 1024 tile a layer.
  alb = colour (sRGB)          nrm = normal x, normal y, height
usage: python3 tools/make_food_textures.py <dir with dl_acgfood, dl_acgfood4k, dl_skfood> [layer ...]
"""
import sys, os, glob, json
import numpy as np, cv2
from concurrent.futures import ProcessPoolExecutor
S = sys.argv[1]; ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'public/assets/food'); TMP = os.path.join(S, 'food_layers'); N = 1024
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)

def acg(name, kind, d='dl_acgfood'):
    f = glob.glob(f'{S}/{d}/{name}/*_{kind}.jpg')
    return cv2.imread(f[0]).astype(np.float32) / 255 if f else None
def blur(a, s, m=None):
    k = max(1, int(s / 6)); small = (max(8, a.shape[1] // k), max(8, a.shape[0] // k))    # wide blurs on a small copy
    def g(x): return cv2.resize(cv2.GaussianBlur(cv2.resize(x, small, interpolation=cv2.INTER_AREA), (0, 0), s / k), (a.shape[1], a.shape[0]))
    if m is None: return g(a)
    w = g(m); n = g(a * (m[..., None] if a.ndim == 3 else m))
    return n / np.maximum(w[..., None] if a.ndim == 3 else w, 1e-3)

def source(col, mask, height=None, normal=None, flat=160, scale=1.0, lum_h=0.0, hflat=None):
    """-> (stack HxWx(3 colour + 1 height + 2 normal), mask). Lighting gradients of the scan are divided out."""
    if scale != 1.0:
        r = lambda x: None if x is None else cv2.resize(x, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
        col, mask, height, normal = r(col), r(mask), r(height), r(normal)
    m = (mask > 0.98).astype(np.float32)
    mean = (col * m[..., None]).sum((0, 1)) / m.sum()
    c = np.clip(col * (mean / np.maximum(blur(col, flat, m), 0.03)), 0, 1)
    L = c @ np.array([.0722, .7152, .2126], np.float32)
    h = np.zeros_like(L)
    if height is not None: h = height - blur(height, hflat or flat * .5, m)
    if lum_h: h = h + lum_h * (L - blur(L, 28, m))            # dark pits are pores: colour doubles as relief on crumb
    n = np.zeros((*L.shape, 2), np.float32) if normal is None else np.dstack([normal[..., 2] * 2 - 1, normal[..., 1] * 2 - 1])
    return np.dstack([c, h, n]).astype(np.float32), m

def rects(shape, rs):
    m = np.zeros(shape[:2], np.float32); H, W = m.shape
    for x0, y0, x1, y1 in rs: m[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)] = 1
    return m

def sharp(col, lo, win=24):
    """1 where the scan has real surface, 0 in the smeared filler photogrammetry leaves between its patches"""
    g = col.mean(2); d = g - cv2.GaussianBlur(g, (0, 0), 1.5)
    return cv2.erode((np.sqrt(np.maximum(cv2.blur(d * d, (win, win)), 0)) > lo).astype(np.float32), np.ones((win, win)))

def seam(e):
    """min-cost path down the rows of e -> column per row"""
    c = e.copy(); R, C = c.shape
    for i in range(1, R):
        l = np.r_[np.inf, c[i - 1, :-1]]; r = np.r_[c[i - 1, 1:], np.inf]
        c[i] += np.minimum(np.minimum(l, c[i - 1]), r)
    p = np.zeros(R, int); p[-1] = c[-1].argmin()
    for i in range(R - 2, -1, -1):
        a = max(0, p[i + 1] - 1); p[i] = a + c[i, a:min(C, p[i + 1] + 2)].argmin()
    return p

def quilt(srcs, block, seed, K=260, w=(1, 1, 1, 2, .3, .3)):
    rng = np.random.default_rng(seed); O = block // 3; st = block - O; n = max(3, round(N / st)); st = N / n
    O = int(block - st) ; ch = srcs[0][0].shape[2]; W = np.sqrt(np.array(w, np.float32))[:ch]
    out = np.zeros((N, N, ch), np.float32); have = np.zeros((N, N), np.float32)
    ok = []                                                   # valid window corners per source
    for a, m in srcs:
        I = cv2.integral(m); b = block
        s = I[b:, b:] - I[:-b, b:] - I[b:, :-b] + I[:-b, :-b]
        ys, xs = np.nonzero(s >= b * b - .5); ok.append((ys, xs))
    tot = np.array([len(o[0]) for o in ok], float); assert tot.sum() > 0, f'no window fits {block} coverage {[float(m.mean()) for _, m in srcs]}'
    pr = tot / tot.sum(); used = []
    for gy in range(n):
        for gx in range(n):
            y0, x0 = int(gy * st), int(gx * st)
            iy, ix = (np.arange(block) + y0) % N, (np.arange(block) + x0) % N
            cur, hv = out[np.ix_(iy, ix)], have[np.ix_(iy, ix)]
            best = None; sub = slice(None, None, 3); hs = hv[sub, sub, None]
            for _ in range(K):
                si = rng.choice(len(srcs), p=pr); j = rng.integers(len(ok[si][0])); sy, sx = ok[si][0][j], ok[si][1][j]
                pen = sum(1 for u in used[-40:] if u[0] == si and abs(u[1] - sy) < block * .4 and abs(u[2] - sx) < block * .4)
                p = srcs[si][0][sy:sy + block, sx:sx + block]
                d = (((p[sub, sub] - cur[sub, sub]) * W) ** 2 * hs).sum() / max(hs.sum(), 1) * (1 + .5 * pen) + 1e-5 * pen
                if best is None or d < best[0]: best = (d, si, sy, sx)
            _, si, sy, sx = best; used.append((si, sy, sx)); p = srcs[si][0][sy:sy + block, sx:sx + block]
            e = (((p - cur) * W) ** 2).sum(2); mk = np.ones((block, block), np.float32); t = np.arange(block)
            if hv[block // 2, 0] > 0: c = seam(e[:, :O]); mk = np.minimum(mk, (t[None] > c[:, None]))
            if hv[0, block // 2] > 0: c = seam(e[:O].T); mk = np.minimum(mk, (t[:, None] > c[None]))
            if hv[block // 2, -1] > 0: c = seam(e[:, -O:]); mk = np.minimum(mk, (t[None] < block - O + c[:, None]))
            if hv[-1, block // 2] > 0: c = seam(e[-O:].T); mk = np.minimum(mk, (t[:, None] < block - O + c[None]))
            a = cv2.GaussianBlur(mk.astype(np.float32), (0, 0), 1.6) if hv.any() else mk
            a = np.where(hv > 0, a, 1)[..., None]
            out[np.ix_(iy, ix)] = cur * (1 - a) + p * a; have[np.ix_(iy, ix)] = 1
    return out

def integrate(nx, ny):
    """height from a (tiling) normal field, Frankot-Chellappa"""
    u, v = np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N)); d = u * u + v * v; d[0, 0] = 1
    P, Q = np.fft.fft2(-nx), np.fft.fft2(ny)
    z = (-1j * u * P - 1j * v * Q) / d / (2 * np.pi); z[0, 0] = 0
    return np.real(np.fft.ifft2(z)).astype(np.float32)
def wrapblur(a, s): return cv2.GaussianBlur(np.pad(a, 128, mode='wrap'), (0, 0), s)[128:-128, 128:-128]

def layer(name):
    if name == 'cookie':       # golden sugar cookies: fissures, toasted patches, sugar grain
        c, o, h = (acg('CookieSet001', k, 'dl_acgfood4k') for k in ('Color', 'Opacity', 'Displacement'))
        m = cv2.erode(o[..., 0], np.ones((90, 90)))
        a = quilt([source(c, m, h[..., 0], lum_h=.15)], 300, 3); amp = 2.2
    elif name == 'biscuit':    # caramelised spiced biscuit: tight sandy grain (its stamped picture filtered out)
        c, o, h = (acg('CookieSet002', k, 'dl_acgfood4k') for k in ('Color', 'Opacity', 'Displacement'))
        m = cv2.erode(o[..., 0], np.ones((40, 40)))
        a = quilt([source(c, m, h[..., 0], flat=14, hflat=9, lum_h=.5)], 210, 5); amp = 1.7
    elif name == 'crust':      # blistered roll crust
        c, n = acg('3DBread007_', 'Color') if False else acg('3DBread007', 'Color'), acg('3DBread007', 'NormalGL')
        a = quilt([source(c, rects(c.shape, [(.17, .05, .37, .45), (.47, .44, .66, .60), (.68, .02, .74, .3)]), None, n, scale=1.5, lum_h=.1)], 230, 7); amp = 1.0
    elif name == 'cake':       # muffin top: matte, tiny burst bubbles
        c, n = acg('3DCake001', 'Color'), acg('3DCake001', 'NormalGL')
        g = c[..., 1]; base = blur(g, 60); hsv = cv2.cvtColor(c, cv2.COLOR_BGR2HSV)
        bad = cv2.dilate(((np.abs(g - base) > .16) | (hsv[..., 1] < .55)).astype(np.float32), np.ones((7, 7)))
        a = quilt([source(c, sharp(c, .0045, 16) * (1 - bad), None, n, scale=1.8, flat=60, lum_h=.25)], 130, 9, K=300); amp = 1.4
    elif name == 'crumb':      # white bread, cut face: open pores, torn webs
        c = cv2.imread(f'{S}/dl_skfood/toast/textures/material_0_baseColor.jpeg').astype(np.float32) / 255
        a = quilt([source(c, rects(c.shape, [(.32, .24, .70, .55), (.40, .16, .68, .30)]), scale=1.5, flat=110, lum_h=1.0)], 260, 11); amp = 3.2
    elif name == 'sponge':     # fine cake crumb (a cocoa sponge; the shader re-tints it)
        c = cv2.imread(f'{S}/dl_skfood/sacher_cream/textures/sachertortenstueckmitschlag_reduced_u1_v1_baseColor.png').astype(np.float32) / 255
        a = quilt([source(c, rects(c.shape, [(.47, .325, .79, .41), (.46, .46, .77, .555)]), flat=70, lum_h=1.4)], 250, 13); amp = 3.0
    elif name == 'cream':      # whipped cream: soft folds and tiny air holes
        c = cv2.imread(f'{S}/dl_skfood/vanilla_slice/textures/objcake_baseColor.jpeg').astype(np.float32) / 255
        hsv = cv2.cvtColor(c, cv2.COLOR_BGR2HSV); m = rects(c.shape, [(.55, .30, .77, .58)]) * sharp(c, .003, 20)
        m *= 1 - cv2.dilate(((hsv[..., 2] < .60) | (hsv[..., 1] > .30)).astype(np.float32), np.ones((9, 9)))
        c = cv2.bilateralFilter(c, 7, .05, 3)                    # camera grain off, folds kept
        a = quilt([source(c, m, flat=40, lum_h=.9)], 190, 15, K=400); amp = 1.0
    elif name == 'powder':     # icing sugar and flour lying loose
        c, n = acg('Snow010A', 'Color'), acg('Snow010A', 'NormalGL')
        a = quilt([source(c, np.ones(c.shape[:2], np.float32), None, n, flat=40, lum_h=1.0)], 300, 17); amp = 1.4
        a[..., 4:6] -= np.dstack([wrapblur(a[..., 4], 14), wrapblur(a[..., 5], 14)])
    if np.abs(a[..., 4:6]).max() > 0:
        h = integrate(a[..., 4] - a[..., 4].mean(), a[..., 5] - a[..., 5].mean()); h = h / (h.std() + 1e-6) * .06 + a[..., 3]
    else: h = a[..., 3]
    h = h - wrapblur(h, 60) * .6
    lo, hi = np.percentile(h, [.4, 99.6]); h = np.clip((h - lo) / (hi - lo), 0, 1)
    hs = wrapblur(h, .8) * amp * 6                                         # relief in pixels
    dx = (np.roll(hs, -1, 1) - np.roll(hs, 1, 1)) / 2; dy = (np.roll(hs, -1, 0) - np.roll(hs, 1, 0)) / 2
    inv = 1 / np.sqrt(1 + dx * dx + dy * dy)
    nrm = np.dstack([h, dy * inv * .5 + .5, -dx * inv * .5 + .5])          # BGR: height, ny (up), nx
    np.save(f'{TMP}/{name}.npy', np.dstack([a[..., :3], nrm]).astype(np.float32))
    return name, [float(x) for x in ((np.clip(a[..., 2::-1], 0, 1) ** 2.2).mean((0, 1)))]

ORDER = ['cookie', 'biscuit', 'crust', 'cake', 'crumb', 'sponge', 'cream', 'powder']
if __name__ == '__main__':
    want = sys.argv[2:] or ORDER; mf = f'{TMP}/means.json'; means = json.load(open(mf)) if os.path.exists(mf) else {}
    cv2.setNumThreads(1)
    with ProcessPoolExecutor(4) as ex: means.update(dict(ex.map(layer, want)))
    json.dump(means, open(mf, 'w'))
    if all(os.path.exists(f'{TMP}/{n}.npy') for n in ORDER):
        L = [np.load(f'{TMP}/{n}.npy') for n in ORDER]; u8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)
        cv2.imwrite(f'{OUT}/alb.webp', u8(np.vstack([l[..., :3] for l in L])), [cv2.IMWRITE_WEBP_QUALITY, 90])
        cv2.imwrite(f'{OUT}/nrm.webp', u8(np.vstack([l[..., 3:] for l in L])), [cv2.IMWRITE_WEBP_QUALITY, 92])
        json.dump({'layers': ORDER, 'mean': [means[n] for n in ORDER]}, open(f'{OUT}/layers.json', 'w'))
        s = [cv2.resize(u8(l[..., :3]), (460, 460), interpolation=cv2.INTER_AREA) for l in L]; t = [cv2.resize(u8(l[..., 3:]), (460, 460), interpolation=cv2.INTER_AREA) for l in L]
        cv2.imwrite(f'{S}/src_search/layers.jpg', np.vstack([np.hstack(s[:4]), np.hstack(s[4:]), np.hstack(t[:4]), np.hstack(t[4:])]))
        print('ok', {f: os.path.getsize(f'{OUT}/{f}') >> 10 for f in os.listdir(OUT)}, means)
