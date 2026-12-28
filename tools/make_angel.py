"""What the angel is made of, painted from nothing: white feathers barb by barb, a strip of old gilded carving for the wheels, and the
sea of cloud outside its door (marched through noise). Writes public/assets/angel/{feathers,gilt,gilt_n}.webp, public/assets/doorstep/clouds.webp.

    python3 tools/make_angel.py feathers | gilt | clouds [preview.jpg]
"""
import sys, os, numpy as np, cv2
from PIL import Image
OUT = 'public/assets/angel'; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(7)
S = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


# ---------------------------------------------------------------- feathers: four on one sheet, each 256 x 1024, the quill at the bottom
def feather(W, H, lead, trail, tip, fluff, curl, seed, splits):
    """lead/trail = how far the vane reaches to each side, tip = how blunt, fluff = share of loose down at the foot"""
    r = np.random.default_rng(seed); k = 2; w, h = W * k, H * k; col = np.zeros((h, w), np.float32); al = np.zeros((h, w), np.float32); hi = np.zeros((h, w), np.float32)
    spine = lambda t: w * (0.5 + 0.10 * (trail - lead) / (trail + lead)) + w * curl * (t ** 2) * 0.5
    env = lambda t: np.minimum(1, (t / 0.20)) ** 0.7 * (0.80 + 0.20 * np.sin(np.pi * np.clip(t * 0.9 + 0.08, 0, 1))) * np.maximum(0.0, 1 - np.maximum(0, (t - (1 - tip)) / tip) ** 2.0) ** 0.62 * 0.94
    cut = {s: [(r.uniform(0.25, 0.92), r.uniform(0.010, 0.030), r.uniform(0.3, 0.9)) for _ in range(splits)] for s in (-1, 1)}
    N = 2600 if fluff > 0.9 else 1600
    for s in (-1, 1):
        reach = lead if s < 0 else trail
        for i in range(N):
            t = (i + r.uniform(0, 1)) / N * 0.97 + 0.02; y0 = h * (0.985 - 0.925 * t); x0 = spine(t); loose = S(fluff - t, -0.03, 0.10) if fluff else 0; L = reach * w * 0.5 * env(t) * (1 - 0.05 * r.uniform() - 0.25 * loose * r.uniform())
            a = np.radians(38 - 12 * t + 46 * S(t, 1 - tip * 1.25, 1.0) + (r.uniform(-24, 24) if loose > 0.4 else r.normal(0, 0.8))); gap = 0
            for c, d, q in cut[s]:
                e = (t - c) / d
                if abs(e) < 1.6: gap += np.sign(e) * np.exp(-e * e * 1.4) * 0.20 * q
            n = 14; u = np.linspace(0, 1, n); bx = x0 + s * L * u * np.cos(a * (1 - 0.25 * u)); by = y0 - L * u * np.sin(a) * (1 + 0.65 * u) - gap * L * u ** 2 * 0.8 + (r.uniform(-1, 1) * 16 * u ** 2 * loose * k)
            if loose > 0.4: bx += np.sin(u * 7 + r.uniform(0, 6)) * 3.4 * k * u; by += np.cos(u * 6 + r.uniform(0, 6)) * 4 * k * u
            tone = 0.80 + 0.12 * r.uniform() + 0.05 * np.sin(t * 90 + s); pts = np.stack([bx, by], 1); th = 2 if loose < 0.4 else 1
            for j in range(n - 1):
                p, q = pts[j], pts[j + 1]; v = float(tone * (0.90 + 0.12 * u[j])); P, Q = (int(p[0] * 8), int(p[1] * 8)), (int(q[0] * 8), int(q[1] * 8)); cv2.line(col, P, Q, v, th, cv2.LINE_AA, 3); cv2.line(al, P, Q, float(1 - 0.35 * loose - 0.35 * loose * u[j]), th, cv2.LINE_AA, 3); cv2.line(hi, P, Q, float(0.55 + 0.35 * tone * (1 - u[j] * 0.4)), th, cv2.LINE_AA, 3)
    t = np.linspace(0, 0.985, 80); X, Y = spine(t), h * (0.998 - 0.925 * t)
    for j in range(79):
        th = max(1, int(round(w * 0.030 * (1 - t[j]) ** 0.8))); P, Q = (int(X[j] * 8), int(Y[j] * 8)), (int(X[j + 1] * 8), int(Y[j + 1] * 8)); cv2.line(al, P, Q, 1.0, th + 1, cv2.LINE_AA, 3); cv2.line(col, P, Q, 0.80, th + 1, cv2.LINE_AA, 3); cv2.line(col, (P[0] - 6, P[1]), (Q[0] - 6, Q[1]), 0.97, max(1, th - 1), cv2.LINE_AA, 3); cv2.line(hi, P, Q, 1.35, th + 1, cv2.LINE_AA, 3)
    al = np.clip(cv2.GaussianBlur(al, (0, 0), 0.8) * 1.25, 0, 1); body = cv2.GaussianBlur(al, (0, 0), 5 * k); col = np.where(al > 0.02, cv2.GaussianBlur(col, (0, 0), 0.6) / np.maximum(al, 0.4), 0.85); hi = cv2.GaussianBlur(hi, (0, 0), 0.8) + 0.5 * cv2.GaussianBlur(hi, (0, 0), 6 * k)
    col = np.clip(col, 0.45, 1.0) * (0.90 + 0.10 * body); f = lambda z: cv2.resize(z, (W, H), interpolation=cv2.INTER_AREA); return f(col.astype(np.float32)), f(al), f(hi)


def feathers(prev=None):
    F = [feather(256, 1024, 0.40, 0.88, 0.22, 0.10, -0.10, 1, 5), feather(256, 1024, 0.70, 0.88, 0.26, 0.16, -0.05, 2, 5), feather(256, 1024, 0.88, 0.90, 0.42, 0.26, 0.0, 3, 3), feather(256, 1024, 0.92, 0.92, 0.55, 1.20, 0.03, 4, 0)]
    c = np.hstack([f[0] for f in F]); a = np.hstack([f[1] for f in F]); h = np.hstack([f[2] for f in F]); gx = np.gradient(h, axis=1); rgb = np.stack([c * 1.00, c * 0.985 + 0.004, c * 0.955 + 0.012], -1)
    rgb *= np.clip(1 + gx * 0.9, 0.80, 1.15)[..., None]; mean = np.array([0.90, 0.885, 0.86]); fill = cv2.blur(np.where(a[..., None] > 0.3, rgb, 0).astype(np.float32), (41, 41)) / np.maximum(cv2.blur((a > 0.3).astype(np.float32), (41, 41)), 0.03)[..., None]; fill = np.where(cv2.blur((a > 0.3).astype(np.float32), (41, 41))[..., None] > 0.03, fill, mean); rgb = np.where(a[..., None] > 0.25, rgb, fill)
    im = np.clip(np.dstack([rgb, a]) * 255, 0, 255).astype(np.uint8); Image.fromarray(im, 'RGBA').save(f'{OUT}/feathers.webp', quality=84, alpha_quality=80, method=6, exact=True)
    if prev: bg = np.array([70, 80, 100]); al = a[..., None]; cv2.imwrite(prev, (np.clip(rgb * 255 * al + bg * (1 - al), 0, 255)[..., ::-1]).astype(np.uint8))


# ---------------------------------------------------------------- old gilding: carved lime wood, red clay, gold leaf, and hands
def fbm(h, w, base, octs=5, seed=0, wrapx=True):
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1
    for o in range(octs):
        ny, nx = max(2, base * 2 ** o * h // w), base * 2 ** o; g = r.uniform(-1, 1, (ny + 3, nx)).astype(np.float32); g = np.hstack([g[:, -2:], g, g[:, :3]]); m = cv2.resize(g, None, fx=w / nx, fy=(h / ny), interpolation=cv2.INTER_CUBIC); x0 = int(2 * w / nx); m = m[int(h / ny):int(h / ny) + h, x0:x0 + w]; out += amp * m; amp *= 0.5
    return out


def gilt(prev=None):
    W, H = 2048, 256; y, x = np.mgrid[0:H, 0:W].astype(np.float32); v = (y + 0.5) / H; h = np.zeros((H, W), np.float32)
    def beads(c, r, n): u = (x / W * n) % 1 - 0.5; d = np.hypot(u * W / n, (v - c) * H) / (r * H); return np.sqrt(np.clip(1 - d ** 2, 0, 1)) * r * 3
    def roll(c, r): d = np.abs(v - c) / r; return np.sqrt(np.clip(1 - d ** 2, 0, 1)) * r * 2.2
    for c in (0.055, 0.945): h = np.maximum(h, roll(c, 0.045) + 0.02)
    for c in (0.150, 0.850): h = np.maximum(h, beads(c, 0.036, 112))
    for c in (0.205, 0.795): h = np.maximum(h, roll(c, 0.010) * 1.6)
    # a vine that runs from one eye to the next, a curl in every bend; two eyes on a strip
    k = 3; P = np.zeros((H * k, W * k), np.float32); n = 2; q = W * k / n; hh = H * k
    def stroke(pts, w0, w1, z0=0.55, z1=1.0):
        for j in range(len(pts) - 1):
            t = j / (len(pts) - 1); th = max(1, int(w0 + (w1 - w0) * t))
            for ox in (0, -W * k, W * k): cv2.line(P, (int((pts[j][0] + ox) * 4), int(pts[j][1] * 4)), (int((pts[j + 1][0] + ox) * 4), int(pts[j + 1][1] * 4)), float(z0 + (z1 - z0) * t), th, cv2.LINE_AA, 2)
    def leaf(p0, d, ln, wd, bend=0.8):
        tt = np.linspace(0, 1, 15); ang = d + bend * tt; st = np.stack([np.cos(ang), np.sin(ang)], 1) * ln / 14; L = np.array(p0) + np.vstack([[0, 0], np.cumsum(st[1:], 0)]); w = lambda j: max(2, wd * np.sin((j + 0.7) / 15 * np.pi) ** 0.8)
        for j in range(14): stroke([L[j], L[j + 1]], w(j), w(j), 0.75, 0.75)
        for j in range(12): stroke([L[j], L[j + 1]], 3, 3, 0.35, 0.35)
    for i in range(n):
        cx = (i + 0.5) * q; x0 = cx + q * 0.150; x1 = cx + q * 0.850; m = np.linspace(0, 1, 160); bends = 5; Y = lambda t: hh * (0.5 + 0.085 * np.sin(t * np.pi * bends)); X = lambda t: x0 + (x1 - x0) * t; stroke(list(np.stack([X(m), Y(m)], 1)), 13, 13, 0.7, 0.7)
        for b_ in range(bends):
            t = (b_ + 0.5) / bends; up = 1 if b_ % 2 == 0 else -1; c = np.array([X(t), hh * (0.5 - up * 0.030)]); a_ = np.linspace(0, 1, 60); R = hh * 0.135 * (1 - a_ * 0.86); th = up * (np.pi * 0.5 + a_ * 2 * np.pi * 1.35); stroke(list(np.stack([c[0] + np.cos(th) * R * 1.15, c[1] + np.sin(th) * R], 1)), 14, 9, 0.75, 1.0); cv2.circle(P, (int(c[0]) % (W * k), int(c[1])), int(hh * 0.034), 1.0, -1, cv2.LINE_AA)
            for dx, d, ln, wd in ((-0.055, 2.5, 0.20, 30), (0.055, 0.65, 0.20, 30), (0.0, 1.57, 0.10, 34)): leaf((X(t + dx), Y(t + dx) + up * 4), up * d, hh * ln, wd, up * (0.9 if d < 1.5 else -0.9 if d > 2 else 0))
        for sx in (-1, 1): [leaf((cx + sx * q * 0.140, hh * 0.5), (0 if sx > 0 else np.pi) + z, hh * 0.21, 30, sx * z * 0.9) for z in (-0.85, 0.85)]
    P = cv2.resize(P, (W, H), interpolation=cv2.INTER_AREA); soft = cv2.GaussianBlur(P, (0, 0), 1.6); fld = cv2.distanceTransform((P > 0.35).astype(np.uint8), cv2.DIST_L2, 5); carve = np.clip(np.sqrt(np.clip(fld / 8.0, 0, 1)) * 0.120 * (0.6 + 0.5 * soft), 0, 0.14); carve = cv2.GaussianBlur(carve, (0, 0), 0.8)
    u = ((x / W * n) % 1 - 0.5) * W / n; ew = H * 0.50; eh = H * 0.265 * np.sqrt(np.clip(1 - (u / (ew * 1.02)) ** 2, 0.02, 1)); el = np.where(np.abs(u) < ew, np.hypot(np.abs(u) / ew * 0.25, 1) * np.abs((v - 0.5) * H) / eh + 0.10 * (np.abs(u) / ew) ** 6, 3); rim = np.exp(-((el - 1.0) / 0.13) ** 2) * 0.085; carve = np.where(el < 1.06, 0, carve); h = np.maximum(h, carve + rim)
    h += 0.0035 * fbm(H, W, 24, 4, 5) + 0.0045 * fbm(H, W, 8, 3, 6)
    crack = np.abs(fbm(H, W, 20, 4, 9)); crack = np.exp(-(crack / 0.012) ** 2) * S(fbm(H, W, 6, 2, 10), 0.55, 0.8); h -= 0.012 * crack
    pad = np.hstack([h[:, -64:], h, h[:, :64]]); g = lambda s: cv2.GaussianBlur(pad, (0, 0), s)[:, 64:-64]; cav = np.clip((g(6) - h) * 14, 0, 1); out = np.clip((h - g(9)) * 16, 0, 1)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * H * 0.55; gy = np.gradient(h, axis=0) * H * 1.1; nz = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); N = np.stack([-gx * nz, gy * nz], -1)
    leaf_ = np.array([0.760, 0.535, 0.235]); pale = np.array([0.900, 0.730, 0.430]); bole = np.array([0.400, 0.120, 0.070]); dirt = np.array([0.150, 0.088, 0.045]); wood = np.array([0.560, 0.400, 0.260])
    m1 = fbm(H, W, 10, 5, 11); wear = np.clip(S(out + 0.30 * m1 + 0.10 * fbm(H, W, 60, 3, 12), 0.40, 0.80), 0, 1); lap = np.zeros((H, W), np.float32); lw = W / 26
    for i in range(26): lap += np.exp(-(((x - i * lw - 6 * np.sin(y / 30 + i)) + W / 2) % W - W / 2) ** 2 / 6.0) * 0.5
    c = leaf_ + (pale - leaf_) * (0.45 + 0.30 * m1 + 0.35 * out)[..., None]; c = c * (1 - 0.18 * lap[..., None]); c = c + (bole - c) * (wear * 0.85)[..., None]; c = c + (wood - c) * (S(wear, 0.85, 1.0) * S(m1, 0.2, 0.7) * 0.8)[..., None]; c = c + (dirt - c) * np.clip(cav * 0.85 + 0.25 * crack + 0.10 * S(m1, 0.3, 1), 0, 0.92)[..., None]
    rough = np.clip(0.44 + 0.35 * wear + 0.38 * cav + 0.08 * m1, 0.32, 1); metal = np.clip(1 - 0.95 * wear - 0.7 * cav, 0, 1); Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/gilt.webp', quality=86, method=6)
    Image.fromarray((np.clip(np.dstack([N[..., 0] * 0.5 + 0.5, N[..., 1] * 0.5 + 0.5, rough]), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/gilt_n.webp', quality=88, method=6)
    if prev: L = np.array([-0.5, 0.6, 0.62]); d = np.clip(N[..., 0] * L[0] + N[..., 1] * L[1] + nz * L[2], 0, 1); cv2.imwrite(prev, (np.clip(c * (0.35 + 0.9 * d[..., None]), 0, 1)[:, :1024, ::-1] * 255).astype(np.uint8))


# ---------------------------------------------------------------- the sea of cloud, a little after dawn
def clouds(prev=None):
    from concurrent.futures import ProcessPoolExecutor
    W, H = (3072, 1536) if not prev else (1024, 512); rows = np.array_split(np.arange(H), 24)
    with ProcessPoolExecutor(4) as ex: im = np.vstack(list(ex.map(march, [(r, W, H) for r in rows])))
    im = np.clip(im / (0.75 + 0.42 * im), 0, 1) ** (1 / 2.2); im += rng.uniform(-1, 1, im.shape[:2])[..., None] / 300; out = (np.clip(im, 0, 1) * 255).astype(np.uint8)
    if prev: cv2.imwrite(prev, out[..., ::-1])
    else: Image.fromarray(out).save('public/assets/doorstep/clouds.webp', quality=88, method=6); print(os.path.getsize('public/assets/doorstep/clouds.webp') // 1024, 'KB')


_T = None
def tex():
    global _T
    if _T is None:
        r = np.random.default_rng(21); n = 96; out = np.zeros((n, n, n), np.float32); from scipy.ndimage import zoom, gaussian_filter
        def val(c): g = r.uniform(-1, 1, (c, c, c)).astype(np.float32); g = np.pad(g, 3, mode='wrap'); z = zoom(g, n / c, order=3)[int(3 * n / c):int(3 * n / c) + n]; return z[:, int(3 * n / c):int(3 * n / c) + n, int(3 * n / c):int(3 * n / c) + n]
        def worley(c):
            p = (np.stack(np.meshgrid(*[np.arange(c)] * 3, indexing='ij'), -1).reshape(-1, 3) + r.uniform(0, 1, (c ** 3, 3))) / c; from scipy.spatial import cKDTree; t = cKDTree(p, boxsize=1.0); g = (np.stack(np.meshgrid(*[np.arange(n)] * 3, indexing='ij'), -1).reshape(-1, 3) + 0.5) / n; return 1 - np.clip(t.query(g)[0].reshape(n, n, n).astype(np.float32) * c / 0.95, 0, 1)
        out = 0.55 * worley(4) + 0.30 * worley(8) + 0.20 * worley(16) + 0.10 * val(12); _T = (out - out.mean()) / out.std()
    return _T


def march(a):
    from scipy.ndimage import map_coordinates
    rows, W, H = a; T = tex(); n = T.shape[0]; lon = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi; lat = np.pi / 2 - (rows + 0.5) / H * np.pi; LO, LA = np.meshgrid(lon, lat); D = np.stack([np.cos(LA) * np.sin(LO), np.sin(LA), np.cos(LA) * np.cos(LO)], -1).reshape(-1, 3).astype(np.float32)
    sun = np.array([0.45, 0.16, 0.88]); sun /= np.linalg.norm(sun); mu = np.clip(D @ sun, -1, 1)
    e = np.clip(D[:, 1], 0, 1)[:, None]; sky = np.array([1.05, 0.80, 0.66]) * np.exp(-e * 9) + np.array([0.98, 0.72, 0.74]) * (np.exp(-e * 3.2) - np.exp(-e * 9)) * 0.75 + np.array([0.33, 0.50, 0.82]) * (1 - np.exp(-e * 2.6)); sky += np.array([1.0, 0.72, 0.42]) * (0.55 * np.exp((mu[:, None] - 1) * 9) + 0.8 * np.exp((mu[:, None] - 1) * 90)) + np.array([1, .95, .85]) * (6 * np.exp((mu[:, None] - 1) * 4000))
    smp = lambda P, s: map_coordinates(T, ((P * s) * n).T % n, order=1, mode='grid-wrap')
    top = -0.55; deep = -5.5
    def dens(P, fine=True):
        y = P[:, 1]; near = np.clip(14 / (np.hypot(P[:, 0], P[:, 2]) + 1), 0, 1); big = smp(P * np.array([1, 0.55, 1]), 0.060) * 0.66 + smp(P * np.array([1, 0, 1]) + 3.1, 0.021) * 0.80; d = big + (0.26 * smp(P, 0.21) * near if fine else 0) + (0.12 * smp(P, 0.63) * near ** 2 if fine else 0); prof = np.where(y > top, -np.clip((y - top) / 1.5, 0, 4) * 2.4, np.clip((top - y) / 2.2, 0, 1.6) * 2.0); return np.clip(d - 1.05 + prof, 0, 1.4)
    col = np.zeros_like(D); tr = np.ones(len(D), np.float32); hit = np.where(D[:, 1] < 0.42)[0]
    if len(hit):
        d = D[hit]; t0 = np.where(d[:, 1] < -0.02, np.clip(-0.02 / np.minimum(d[:, 1], -0.004), 0.5, 4), 2.5); t = t0.copy(); L = np.zeros((len(hit), 3), np.float32); a = np.ones(len(hit), np.float32); on = np.arange(len(hit)); hg = 0.65 * (1 - 0.36) / (1 + 0.36 - 1.2 * mu[hit]) ** 1.5 * 0.5 + 0.55
        for i in range(96):
            st = (0.075 + 0.036 * t[on]); P = d[on] * t[on, None]; q = dens(P); m = q > 0.004
            if m.any():
                k = on[m]; Pm = P[m]; sh = np.zeros(len(k), np.float32)
                for j, l in enumerate((0.16, 0.42, 0.95, 2.0)): sh += dens(Pm + sun * l, j < 1) * (0.2, 0.34, 0.7, 1.2)[j]
                lit = 1.15 * np.exp(-sh * 2.4) + 0.26 * np.exp(-sh * 0.45); pow_ = 1 - 0.55 * np.exp(-q[m] * 5); h = np.clip((Pm[:, 1] - deep) / (top - deep), 0, 1.2); amb = np.array([0.33, 0.37, 0.56]) * (0.30 + 0.70 * h[:, None] ** 2); c = np.array([1.55, 1.10, 0.80]) * (lit * pow_ * hg[k])[:, None] + amb
                al = 1 - np.exp(-q[m] * st[m] * 3.4); far = np.exp(-(t[k] * 0.026) ** 1.4)[:, None]; c = c * far + sky[hit][k] * (1 - far); L[k] += c * (al * a[k])[:, None]; a[k] *= 1 - al
            t[on] += st; on = on[(a[on] > 0.015) & (t[on] < 75)]
            if not len(on): break
        flat = np.array([0.80, 0.68, 0.70]) * 0.5 + sky[hit] * 0.5; col[hit] = L; tr[hit] = a; sky[hit] = np.where((d[:, 1] < -0.01)[:, None], flat, sky[hit])
    return (col + sky * tr[:, None]).reshape(len(rows), W, 3).astype(np.float32)


if __name__ == '__main__': {'feathers': feathers, 'gilt': gilt, 'clouds': clouds}[sys.argv[1]](*(sys.argv[2:3]))
