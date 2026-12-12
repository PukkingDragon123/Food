"""Remove the printed red flame band from Poly Haven's pot_enamel_01 (CC0) so it reads as a plain
speckled graniteware pot instead of a pot on fire. Fills the motif from the surrounding enamel,
keeping the original speckle pattern as luminance detail."""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
r, g, b = im[..., 0], im[..., 1], im[..., 2]
mx, mn = im.max(-1), im.min(-1)
sat = (mx - mn) / np.maximum(mx, 1e-4)
hue_red = (r >= g) & (r >= b) & ((g - b) / np.maximum(mx - mn, 1e-4) < 4.0)  # red..orange
mask = (sat > 0.6) & hue_red & (mx > 0.5)  # bright orange-red motif only; the brown enamel is darker
# the motif's black drop-shadow strokes sit right beside the bright ones
near = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11))) > 0
mask = mask | (near & (mx < 0.16))
m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.5))
w = np.asarray(m).astype(np.float32)[..., None] / 255
# surrounding enamel colour: wide blur of the unmasked pixels only (normalised convolution)
keep = 1 - (w > 0.02)
def blur(a, rad):
    return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32) / 255
num = np.stack([blur(im[..., k] * keep[..., 0], 24) for k in range(3)], -1)
den = blur(keep[..., 0], 24)[..., None]
base = num / np.maximum(den, 1e-3)
# enamel mottling: fine grain matched to the plain enamel's own high-frequency contrast
lum = im.mean(-1, keepdims=True)
hp = (lum - blur(lum[..., 0], 6)[..., None])[..., 0]
amp = float(hp[keep[..., 0] > 0].std())
rng = np.random.default_rng(7)
grain = blur(np.clip(0.5 + rng.normal(0, 0.18, lum.shape[:2]), 0, 1), 0.8) - 0.5
fill = np.clip(base * (1 + grain[..., None] * amp * 9), 0, 1)
out = im * (1 - w) + fill * w
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(dst, quality=92)
print('masked %.1f%% of texels' % (mask.mean() * 100))
