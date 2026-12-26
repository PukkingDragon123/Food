"""The grocery bag: a kraft paper tube with gusset folds, crumpled for real (random facets over two scales), pinked rim.
    python3 tools/ui/bag_shape.py -> assets_src/ui/bag.npz ; then tools/blender/build_bag.py"""
import os, numpy as np
from scipy.interpolate import LinearNDInterpolator
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
W, D, H, NU, NV = 0.225, 0.14, 0.30, 420, 230; r = np.random.default_rng(5)
u, v = np.meshgrid(np.linspace(0, 1, NU, endpoint=False), np.linspace(0, 1, NV))
def rect(t, w, d, rad):                                      # rounded rectangle by arc length, t 0..1 from the middle of the front
    P = []
    for cx, cy, a in ((w / 2 - rad, -d / 2 + rad, -np.pi / 2), (w / 2 - rad, d / 2 - rad, 0), (-w / 2 + rad, d / 2 - rad, np.pi / 2), (-w / 2 + rad, -d / 2 + rad, np.pi)): P += [(cx + rad * np.cos(a + q), cy + rad * np.sin(a + q)) for q in np.linspace(0, np.pi / 2, 14)]
    P = np.array([(0, -d / 2)] + P + [(0, -d / 2)]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; s /= s[-1]; return np.stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])], -1)
base = rect(u, W, D, 0.006); n = np.stack([base[..., 0] / (W / 2) ** 1, base[..., 1] / (D / 2)], -1); big = np.abs(n[..., 0]) > np.abs(n[..., 1]); N = np.where(big[..., None], np.stack([np.sign(n[..., 0]), 0 * n[..., 0]], -1), np.stack([0 * n[..., 0], np.sign(n[..., 1])], -1))
def facets(k, amp, seed):
    q = np.random.default_rng(seed); p = q.uniform([-0.15, -0.1], [1.15, 1.1], (k, 2)); h = q.normal(size=k) * amp; wrap = np.r_[p, p + [1, 0], p - [1, 0]]; return LinearNDInterpolator(wrap * [2.4, 1], np.r_[h, h, h])(u * 2.4, v)
f = facets(70, 0.0042, 1) + facets(420, 0.0014, 2) + facets(2200, 0.00042, 3); grow = 0.25 + 0.75 * np.clip(v * 4, 0, 1); f = np.nan_to_num(f) * grow
gus = np.exp(-(base[..., 1] / 0.012) ** 2) * big * np.clip((v - 0.12) / 0.7, 0, 1) ** 1.2 * 0.020; belly = 0.007 * np.sin(np.pi * np.clip(v * 1.15, 0, 1)) * (1 - (np.where(big, base[..., 1] / (D / 2), base[..., 0] / (W / 2))) ** 2)
P2 = base * (1 + 0.035 * v[..., None]) + N * (f - gus + belly)[..., None]; pink = 0.0022 * (2 * np.abs(((u * 92) % 1) - 0.5)) + 0.006 * np.sin(u * 9.1 + 1) + 0.004 * np.sin(u * 23)
z = v * H + np.where(v > 0.9, (v - 0.9) / 0.1, 0) * pink + f * 0.5 * grow; z[0] = 0; out = np.clip((v - 0.86) / 0.14, 0, 1) ** 2 * 0.006; P2 = P2 + N * out[..., None]
np.savez_compressed(os.path.join(ROOT, 'assets_src', 'ui', 'bag.npz'), P=np.dstack([P2, z]).astype(np.float32), u=u.astype(np.float32), v=v.astype(np.float32), f=f.astype(np.float32)); print('bag', P2.shape)
