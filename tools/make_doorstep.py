"""What lies behind the front door when somebody from elsewhere stands there: a panorama, turned so that the door looks at the right
part of it, and only as wide as a doorway can show.   python3 tools/make_doorstep.py  ->  public/assets/doorstep/moor.webp
Source: Smelting Tower 01 by Savva Zakharov, Poly Haven, CC0 (assets_src/hdri/smelting_tower_01_4k.hdr)"""
import os, cv2, numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); im = cv2.imread(f'{R}/assets_src/hdri/smelting_tower_01_4k.hdr', cv2.IMREAD_UNCHANGED).astype(np.float32); H, W = im.shape[:2]
im = np.roll(im, int(round((.795 - .352) * W)), 1); u = (np.arange(W) + .5) / W; v = (np.arange(H) + .5) / H
lum = im @ np.array([.0722, .7152, .2126], np.float32); print('sky', np.percentile(lum[:H // 3], 50), 'land', np.percentile(lum[H // 2:], 50))
im = im * (.215 / np.percentile(lum[int(H * .52):int(H * .8)], 50)); lum = im.mean(-1)
# later in the year and later in the day than the photograph: a heavy sky, colder ground
sky = np.clip((lum - .62) / .4, 0, 1) * np.clip((.56 - v) / .03, 0, 1)[:, None]; low = np.clip((v - .12) / .38, 0, 1)[:, None, None]; m = np.median(lum[int(H * .2):int(H * .45)]); dark = (im / m) ** 1.7 * (.40 + .20 * low) * np.array([1.05, 1.0, .97], np.float32)
b = lambda a: cv2.GaussianBlur(a, (0, 0), 6); w = (sky > .98).astype(np.float32); near = b(dark * w[..., None]) / np.maximum(b(w), 1e-4)[..., None]; ring = cv2.dilate(w, np.ones((13, 13), np.uint8)) * (1 - w)      # the bright rim the lens left on the stones takes the colour of the sky beside it
im = np.where(w[..., None] > 0, dark, np.where(ring[..., None] > 0, np.minimum(im, near), im * (1 - sky[..., None]) + sky[..., None] * dark))
g = im.mean(-1, keepdims=True); im = g + (im - g) * .92; im = im / (1 + np.maximum(0, im - .6) * .6)
d = np.abs((u - .75 + .5) % 1 - .5) * 360; keep = np.clip((150 - d) / 8, 0, 1)[None, :, None]; im = im * keep + .4 * (1 - keep)
srgb = np.where(im <= .0031308, im * 12.92, 1.055 * np.clip(im, 1e-6, 1) ** (1 / 2.4) - .055); out = (np.clip(srgb, 0, 1) * 255 + .5).astype(np.uint8); os.makedirs(f'{R}/public/assets/doorstep', exist_ok=True); cv2.imwrite(f'{R}/public/assets/doorstep/moor.webp', out, [cv2.IMWRITE_WEBP_QUALITY, 84]); print(os.path.getsize(f'{R}/public/assets/doorstep/moor.webp') // 1024, 'KB')

# ---- and when the head with the strings is there: a wood, late, with the light still up in the leaves.  Mossy Forest, Poly Haven, CC0 (assets_src/giant/hdri/mossy_forest_4k.hdr)
im = cv2.imread(f'{R}/assets_src/giant/hdri/mossy_forest_4k.hdr', cv2.IMREAD_UNCHANGED).astype(np.float32); H, W = im.shape[:2]; im = np.roll(im, int(round((.75 - .575) * W)), 1); u = (np.arange(W) + .5) / W; v = ((np.arange(H) + .5) / H)[:, None, None]; lum = im.mean(-1, keepdims=True); im = im * (.13 / np.percentile(lum[int(H * .5):int(H * .8)], 50)); im = im / (1 + np.maximum(0, im - .30) * 1.15); g = im.mean(-1, keepdims=True); im = g + (im - g) * 1.12
haze = np.array([.30, .42, .36], np.float32); m = np.exp(-((v - .47) / .075) ** 2) * .34 + np.clip((.44 - v) / .3, 0, 1) * .10; im = im * (1 - m) + haze * m * np.clip(.55 + 1.1 * cv2.GaussianBlur(g, (0, 0), 40)[..., None], 0, 1.5); im = im * (1 - .45 * np.clip((v - .60) / .25, 0, 1)) * np.array([1.02, 1.05, .96], np.float32)
srgb = np.where(im <= .0031308, im * 12.92, 1.055 * np.clip(im, 1e-6, 1) ** (1 / 2.4) - .055); cv2.imwrite(f'{R}/public/assets/doorstep/forest.webp', (np.clip(srgb, 0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80]); print('forest', os.path.getsize(f'{R}/public/assets/doorstep/forest.webp') // 1024, 'KB')
