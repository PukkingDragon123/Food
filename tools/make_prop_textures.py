"""Material maps for the baking props (noise-based surface maps, not illustration).
spun_steel: lathe-spun stainless, rings vary along v (the profile direction of a lathe UV)
kohiki:     white slip glaze with iron specks, pinholes and roughness drift
eggshell:   faint calcium mottling for white eggs
    python3 tools/make_prop_textures.py -> assets_src/textures/<name>/{diff,arm}.jpg
"""
import os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.join(ROOT, 'assets_src', 'textures')
rng = np.random.default_rng(5)


def noise1d(n, scales):
    out = np.zeros(n)
    for s, a in scales:
        k = rng.normal(size=n // s + 2)
        out += a * np.interp(np.arange(n) / s, np.arange(len(k)), k)
    return out


def noise2d(h, w, s):
    small = rng.normal(size=(h // s + 2, w // s + 2)).astype(np.float32)
    im = Image.fromarray(small).resize((w + 2 * s, h + 2 * s), Image.BICUBIC)
    return np.asarray(im)[s:s + h, s:s + w]


def save(name, diff, arm):
    d = os.path.join(TEX, name)
    os.makedirs(d, exist_ok=True)
    Image.fromarray(np.clip(diff, 0, 255).astype(np.uint8)).save(os.path.join(d, 'diff.jpg'), quality=92)
    Image.fromarray(np.clip(arm, 0, 255).astype(np.uint8)).save(os.path.join(d, 'arm.jpg'), quality=92)
    print('tex', name)


def spun_steel():
    H, W = 1024, 64
    rings = noise1d(H, [(1, 0.35), (3, 0.5), (17, 0.6), (90, 0.4)])
    rough = 0.24 + 0.05 * rings / np.abs(rings).max()
    col = 194 + 4 * rings / np.abs(rings).max()
    diff = np.repeat(np.repeat(col[:, None], W, 1)[..., None], 3, 2)
    arm = np.stack([np.full((H, W), 255.0), np.repeat(rough[:, None] * 255, W, 1), np.full((H, W), 255.0)], -1)
    save('spun_steel', diff, arm)


def kohiki():
    N = 512
    base = np.array([238, 232, 218], np.float32)
    mott = noise2d(N, N, 64) * 3.5 + noise2d(N, N, 12) * 1.5
    diff = base + mott[..., None] * np.array([1.0, 0.95, 0.8])
    speck = rng.random((N, N)) > 0.9984
    sp = np.asarray(Image.fromarray((speck * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))) / 255.0
    diff = diff * (1 - sp[..., None] * 0.72) + np.array([92, 60, 40]) * sp[..., None] * 0.72
    pin = rng.random((N, N)) > 0.9993
    pn = np.asarray(Image.fromarray((pin * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))) / 255.0
    diff -= pn[..., None] * 40
    rough = 0.2 + 0.05 * noise2d(N, N, 48) + pn * 0.4
    arm = np.stack([np.full((N, N), 255.0) - pn * 60, np.clip(rough, 0.08, 1) * 255, np.zeros((N, N))], -1)
    save('kohiki', diff, arm)


def eggshell():
    """Akadama (brown) shell: warm base, low-frequency blush, fine dark speckles, chalky flecks, pores."""
    N = 512
    lo = noise2d(N, N, 128) * 0.6 + noise2d(N, N, 40) * 0.4
    base = np.array([198, 143, 104], np.float32)[None, None, :] * (1 + 0.07 * lo[..., None])
    sp = noise2d(N, N, 3)
    speck = np.clip((sp - 1.75) / 0.35, 0, 1) ** 1.2           # sparse dark calcium speckles
    chalk = np.clip((noise2d(N, N, 24) - 1.0) / 0.8, 0, 1) * 0.5   # pale chalky flecks
    diff = base * (1 - 0.22 * speck[..., None]) + chalk[..., None] * np.array([14, 12, 10])
    pores = noise2d(N, N, 2) * 0.7 + noise2d(N, N, 5) * 0.3
    rough = 0.60 + 0.08 * pores - 0.05 * chalk
    arm = np.stack([np.full((N, N), 255.0), np.clip(rough, 0, 1) * 255, np.zeros((N, N))], -1)
    save('eggshell', diff, arm)
    h = pores * 0.6 - speck * 0.2
    gy, gx = np.gradient(h)
    nx, ny = -gx * 0.5, -gy * 0.5
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nor = np.stack([nx / ln, ny / ln, nz / ln], -1) * 127.5 + 127.5
    Image.fromarray(np.clip(nor, 0, 255).astype(np.uint8)).save(os.path.join(TEX, 'eggshell', 'nor.jpg'), quality=92)


if __name__ == '__main__':
    spun_steel(); kohiki(); eggshell()
