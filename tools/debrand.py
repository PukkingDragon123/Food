"""Take names, logos and stickers off downloaded models: each mark is covered with clean material from right beside it.
    python3 tools/debrand.py        (keeps the untouched texture next to it as *_orig.jpg; run before the Blender builds)"""
import os, shutil, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, median_filter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets_src', 'models')

def load(n):
    f = os.path.join(ROOT, n.split('/')[0], 'textures', n.split('/')[-1] + '_diff_1k.jpg'); o = f.replace('.jpg', '_orig.jpg')
    if not os.path.exists(o): shutil.copy(f, o)
    return f, np.asarray(Image.open(o).convert('RGB')).astype(np.float32)

def clone(a, box, dx, dy, feather=5):
    """cover box (x0, y0, x1, y1) with the same-sized piece dx, dy away; tone matched to the box's rim"""
    x0, y0, x1, y1 = box; m = np.zeros(a.shape[:2], np.float32); m[y0:y1, x0:x1] = 1; m = gaussian_filter(m, feather)[..., None]; m = np.clip(m * 1.9 - 0.45, 0, 1)
    src = np.roll(a, (-dy, -dx), (0, 1)); ring = (m[..., 0] > 0.02) & (m[..., 0] < 0.6); src = src + (a[ring].mean(0) - src[ring].mean(0)); return a * (1 - m) + src * m

def wipe(a, box, q=72, keep=0.7):
    """a printed label on ribbed plastic: every row goes back to the plastic's own tone, with its fine grain kept"""
    x0, y0, x1, y1 = box; p = a[y0:y1, x0:x1]; row = np.percentile(p, q, axis=1, keepdims=True); row = median_filter(row, (3, 1, 1)); rng = np.random.default_rng(4)
    mott = gaussian_filter(rng.normal(size=p.shape[:2]), 22) * 60 + gaussian_filter(rng.normal(size=p.shape[:2]), 3) * 9; b = a.copy(); b[y0:y1, x0:x1] = row + mott[..., None]
    m = np.zeros(a.shape[:2], np.float32); m[y0 + 3:y1, x0:x1 - 3] = 1; m = gaussian_filter(m, 2.5)[..., None]; return a * (1 - m) + b * m

def save(f, a): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f, quality=95); print(os.path.basename(f))

f, a = load('multi_cleaner_bottle'); a = wipe(a, (0, 584, 284, 1024)); a = wipe(a, (284, 728, 522, 1024)); save(f, a)
f, a = load('vintage_microwave'); a = clone(a, (44, 240, 146, 262), 160, 0, 3); a = clone(a, (52, 312, 100, 342), 0, -40, 3) if False else a; save(f, a)
f, a = load('modified_thermos'); a = clone(a, (282, 776, 350, 898), -90, -30); save(f, a)
f, a = load('boombox'); a = clone(a, (10, 112, 104, 134), 0, -22, 2); a = clone(a, (552, 380, 682, 508), -170, 4); a = clone(a, (738, 512, 852, 640), 0, 110); a = clone(a, (712, 776, 846, 918), 4, -130); save(f, a)
