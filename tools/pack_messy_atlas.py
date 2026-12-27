"""the furniture's little squares -> one picture each: assets_src/messy/atlas_{c,n,r}.png and order.json (which square is whose)"""
import cv2, json, os, numpy as np
from scipy import ndimage as ni
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{ROOT}/assets_src/messy'; ids = sorted(f[:-4] for f in os.listdir(f'{D}/low') if f.endswith('.npz')); assert len(ids) <= 64
# the big things that stand near you get a big square, the little ones a little one
area = lambda i: (lambda p: np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum())(np.load(f'{D}/low/{i}.npz')['p']); big = [i for i in ids if cv2.imread(f'{D}/low/{i}_c.png', -1).shape[0] == 1024]; rest = sorted((i for i in ids if i not in big), key=area, reverse=True); n = (16 - len(big)) * 4 - 1
while n + -(-(len(rest) - n) // 4) > (16 - len(big)) * 4: n -= 1
free = [(c * 256, r * 256) for r in range(0, 16, 4) for c in range(0, 16, 4)]; put = {}                                          # quarters of quarters, of a picture 4096 wide
for i in big: put[i] = (*free.pop(0), 1024)
free = [(x + a * 512, y + b * 512) for x, y in free for b in (0, 1) for a in (0, 1)]
for i in rest[:n]: put[i] = (*free.pop(0), 512)
free = [(x + a * 256, y + b * 256) for x, y in free for b in (0, 1) for a in (0, 1)]
for i in rest[n:]: put[i] = (*free.pop(0), 256)
for q, px in (('c', 512), ('n', 512), ('r', 256)):
    A = np.zeros((px * 8, px * 8, 3), 'u1'); A[:] = (255, 128, 128) if q == 'n' else 0
    for i, (x, y, w) in put.items():
        x, y, w = (v * px // 512 for v in (x, y, w))
        im = cv2.imread(f'{D}/low/{i}_{q}.png', -1); ok = im[..., 3] > 127; im = im[..., :3]; im = im[tuple(ni.distance_transform_edt(~ok, return_distances=False, return_indices=True))] if ok.any() else im; A[y:y + w, x:x + w] = cv2.resize(im, (w, w), interpolation=cv2.INTER_AREA) if w != im.shape[0] else im
    cv2.imwrite(f'{D}/atlas_{q}.png', A)
json.dump({i: [v / 4096 for v in s] for i, s in put.items()}, open(f'{D}/order.json', 'w')); print(len(ids), 'squares', len(big), n, len(rest) - n)
