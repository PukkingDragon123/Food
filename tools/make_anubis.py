"""Pictures for Anubis.   python3 tools/make_anubis.py coat HEAD|BODY size   (called by tools/blender/build_anubis2.py)
His coat: noise smeared along the way the hair lies, so it has strands and tufts; the eye paint is drawn on top of it the way it was drawn on walls."""
import sys, os, numpy as np, cv2
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WORK = f'{ROOT}/assets_src/anubis'; V = np.array; S_ = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def n3(p):                                                                       # smooth value noise in space
    i = np.floor(p).astype(np.int32); f = (p - i).astype(np.float32); f = f * f * (3 - 2 * f); o = 0.
    for c in range(8):
        d = V([(c >> k) & 1 for k in range(3)]); q = (i + d).astype(np.uint32); h = q[:, 0] * np.uint32(73856093) ^ q[:, 1] * np.uint32(19349663) ^ q[:, 2] * np.uint32(83492791); h ^= h >> np.uint32(13); h *= np.uint32(1274126177); h ^= h >> np.uint32(16); w = np.prod(np.where(d, f, 1 - f), 1); o = o + w * (h & np.uint32(0xffff)).astype(np.float32) / 65535.
    return o
def smear(p, F, width, length, steps):
    a = sum(n3((p + F * t) / width) for t in np.linspace(-.5, .5, steps) * length) / steps; a = (a - a.mean()) / a.std(); return np.clip(.5 + .24 * a, 0, 1)
fbm = lambda p, s, o=4: sum(n3(p * s * 2 ** k + 7 * k) / 2 ** k for k in range(o)) / sum(1 / 2 ** k for k in range(o))
srgb = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
def line(u, w, pts, wide):                                                       # how deep a texel lies inside a brush stroke; `wide` along it
    best = np.full(len(u), 9.); pts = V(pts, float); n = len(pts) - 1
    for k in range(n): a, b = pts[k], pts[k + 1]; d = b - a; t = np.clip(((u - a[0]) * d[0] + (w - a[1]) * d[1]) / (d @ d), 0, 1); r = np.hypot(u - a[0] - d[0] * t, w - a[1] - d[1] * t); best = np.minimum(best, r / np.interp((k + t) / n, np.linspace(0, 1, len(wide)), wide))
    return best
def curve(q, n=24): q = V(q, float); t = np.linspace(0, len(q) - 1, n); i = np.minimum(len(q) - 2, t.astype(int)); f = (t - i)[:, None]; g = lambda k: q[np.clip(k, 0, len(q) - 1)]; return .5 * (2 * g(i) + (g(i + 1) - g(i - 1)) * f + (2 * g(i - 1) - 5 * g(i) + 4 * g(i + 1) - g(i + 2)) * f ** 2 + (3 * g(i) - g(i - 1) - 3 * g(i + 1) + g(i + 2)) * f ** 3)
def coat(name, size):
    M = np.load(f'{WORK}/{name}_maps.npz'); N = M['pos'].shape[0]; ok = (np.abs(M['pos']).sum(2) > 1e-5); p = M['pos'][ok].astype(np.float32); nn = M['nor'][ok]; F = M['flow'][ok].astype(np.float32); ao = M['ao'][ok][:, 0]; head = name == 'HEAD'
    F -= nn * (F * nn).sum(1, keepdims=True); F /= np.linalg.norm(F, axis=1, keepdims=True) + 1e-6; F = F.astype(np.float32); tail = (p[:, 1] > .16) & ~head
    a = smear(p, F, .00085 if head else .0016, .012 if head else .018, 12); b = smear(p + 3, F, .0034 if head else .006, .020 if head else .034, 10); big = fbm(p, 9); h = .62 * a + .38 * b
    root, tip = V([.0052, .0048, .0055]), V([.066, .054, .047]); k = (S_(h, .18, .92) ** 1.35)[:, None]; c = root * (1 - k) + tip * k; c *= (.70 + .65 * S_(big, .30, .70))[:, None]; warm = (S_(fbm(p + 5, 6), .48, .66) * .55)[:, None]; c = c * (1 - warm) + c * V([1.55, 1.02, .70]) * warm
    ro = .80 - .14 * a; me = np.zeros(len(p)); H = h.copy()
    if head:
        y, z, x = p[:, 1], p[:, 2], np.abs(p[:, 0]); old = S_(-y, .085, .20) * S_(a, .74, .90) * .55 * S_(fbm(p + 2, 30, 3), .35, .6); c = c * (1 - old[:, None]) + V([.235, .215, .195]) * old[:, None]                     # grey about the muzzle
        src = M['src'][ok] if 'src' in M else None; r, g, b_ = (src[:, i] for i in range(3)); pink = S_(r - 1.55 * g, .02, .12) * (z > 1.64); leaf = S_(np.minimum(r, g * 1.25) - .9 * b_, .10, .22) * (z > 1.72) * S_(z, 1.768, 1.800)
        down = .35 + .65 * smear(p + 9, F, .0011, .022, 10); ear = V([.155, .066, .052]) * (.55 + .75 * down)[:, None]; hair = (S_(down, .62, .80) * .5)[:, None]; ear = ear * (1 - hair) + V([.030, .022, .020]) * hair; pk = (pink * (1 - leaf))[:, None] * .92; c = c * (1 - pk) + ear * pk; H = H * (1 - .5 * pk[:, 0])
        worn = leaf * S_(.50 * fbm(p + 4, 70, 4) + .42 * b + .55 * S_(z, 1.775, 1.825), .55, .78); gold = V([.50, .300, .080]) * (.50 + .45 * fbm(p, 120, 3) + .35 * a)[:, None]; c = c * (1 - worn[:, None]) + gold * worn[:, None]; ro = ro * (1 - worn) + .56 * worn; me = np.maximum(me, .55 * worn)
        nose = S_(-.5 * ((y + .222) / .014) ** 2 - .5 * ((z - 1.571) / .013) ** 2 - .5 * (x / .017) ** 2, -1.05, -.62) ; wet = n3(p / .0011); c = c * (1 - nose[:, None]) + V([.013, .011, .012]) * (.6 + .9 * wet)[:, None] * nose[:, None]; ro = ro * (1 - nose) + .46 * nose; H = H * (1 - nose) + (.3 + .5 * wet) * nose
        u = (x - .040) * .62 + (y + .1015) * .785; w = z - 1.6275; on = (x > .006) & (y < .04) & (z > 1.585)
        jit = (n3(p / .0045) - .5) * .0007; u, w = u + jit, w + jit; almond = np.r_[curve([(-.0190, -.0035), (-.0085, .0072), (.0040, .0092), (.0175, .0012)], 20), curve([(.0175, .0012), (.0060, -.0078), (-.0080, -.0082), (-.0190, -.0035)], 20)]; best = line(u, w, almond, [.0014, .0021, .0017, .0019, .0014])
        for q, wd in ((curve([(.0165, .0012), (.030, .0010), (.0445, .0050), (.0560, .0075)]), [.0020, .0023, .0019, .0006]), (curve([(-.0190, .0100), (-.0060, .0175), (.0130, .0185), (.0330, .0150), (.0480, .0165)]), [.0007, .0020, .0024, .0019, .0005]), (curve([(-.0010, -.0085), (-.0020, -.0165), (.0000, -.0245)]), [.0018, .0017, .0006]), (curve([(.0050, -.0080), (.0130, -.0165), (.0225, -.0205), (.0285, -.0175), (.0265, -.0130), (.0225, -.0145)], 30), [.0017, .0019, .0017, .0013, .0008])): best = np.minimum(best, line(u, w, q, wd))
        paint = (1 - S_(best, .82, 1.12)) * on * S_(fbm(p + 1, 260, 3), .24, .36); c = c * (1 - paint[:, None]) + V([.62, .385, .105]) * (.70 + .45 * fbm(p, 200, 3))[:, None] * paint[:, None]; ro = ro * (1 - paint) + .66 * paint; me = np.maximum(me, .18 * paint); H = H * (1 - .4 * paint) + .4 * paint; rim = (1 - S_(best, 1.0, 2.1)) * on * (1 - paint); c *= (1 - .6 * rim)[:, None]
    else:
        z = p[:, 2]; sand = S_(.105 - z + .05 * (fbm(p, 30) - .5), 0, .11) * (.25 + .75 * S_(fbm(p + 3, 130, 4) + .25 * (1 - a), .30, .80)) * .42; c = c * (1 - sand[:, None]) + V([.34, .225, .115]) * sand[:, None]; ro += .1 * sand
    c *= (.35 + .65 * np.clip(ao, 0, 1))[:, None] ; out = {}
    for key, val in (('base', srgb(np.clip(c, 0, 1))[:, ::-1]), ('orm', np.stack([me, np.clip(ro, 0, 1), np.ones(len(p))], 1)), ('h', np.repeat(H[:, None], 3, 1))):
        im = np.zeros((N, N, 3), np.float32); im[ok] = val; msk = ok.astype(np.uint8)
        for _ in range(10): bl = cv2.blur(im * msk[..., None], (3, 3)); bw = cv2.blur(msk.astype(np.float32), (3, 3)); g_ = (msk == 0) & (bw > 1e-3); im[g_] = (bl / np.maximum(bw, 1e-3)[..., None])[g_]; msk[g_] = 1                                                                     # paint a little past the seams
        im[msk == 0] = im[ok].mean(0); im = im[::-1]; im = im if N == size else cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA); cv2.imwrite(f'{WORK}/{name}_{key}.png', (np.clip(im, 0, 1) * (65535 if key == 'h' else 255) + .5).astype(np.uint16 if key == 'h' else np.uint8))
    print('coat', name, ok.mean().round(2), flush=True)
if __name__ == '__main__':
    if sys.argv[1] == 'coat': coat(sys.argv[2], int(sys.argv[3]))
