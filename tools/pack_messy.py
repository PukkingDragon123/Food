"""assets_src/messy (build_messy.py -- light 48, then -- clean) -> public/assets/messy/{light,atlas_c,atlas_n,atlas_r}.webp, messy.json, floor.bin and models/messy.glb
    python3 tools/pack_messy.py && node tools/pack_glb.mjs --float public/assets/models/messy.glb"""
import json, math, os, struct, cv2, numpy as np
from scipy import ndimage as ni
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{ROOT}/assets_src/messy'; P = f'{ROOT}/public/assets/messy'; os.makedirs(P, exist_ok=True); J = json.load(open(f'{D}/messy.json')); HOT = J['HOT']
W = lambda n, im, q=90: cv2.imwrite(f'{P}/{n}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])
# ---------------- the light: what so few rays left grainy is smoothed where neighbours agree
ok = np.load(f'{D}/light.npy')[::-1, :, 3] > .5; c = np.load(f'{D}/clean.npy')[::-1].astype('f4'); c = np.clip(np.nan_to_num(c), 0, HOT); s = np.sqrt(c / HOT)
i = ni.distance_transform_edt(~ok, return_distances=False, return_indices=True); s = s[tuple(i)]; l = s ** 2; g = np.where(l <= .0031308, l * 12.92, 1.055 * np.power(np.maximum(l, 1e-8), 1 / 2.4) - .055); W('light', (g[..., ::-1] * 255 + np.random.default_rng(1).random(g.shape) * .9).clip(0, 255).astype('u1'), 91); print('light', 'mean', l[ok].mean() * HOT, 'p99', np.quantile(l[ok], .99) * HOT)
for q, px, k in (('c', 4096, 86), ('n', 2048, 88), ('r', 1024, 88)): im = cv2.imread(f'{D}/atlas_{q}.png'); W('atlas_' + q, cv2.resize(im, (px, px), interpolation=cv2.INTER_AREA) if im.shape[0] != px else im, k)
# ---------------- where feet may go: metres to the nearest thing, every 4 cm
HX, LEN = J['size'][:2]; H = np.load(f'{D}/height.npy'); ny, nx = H.shape; X = (np.arange(nx) + .5) * .02 - HX; Y = (np.arange(ny) + .5) * .02; way = .30 * np.sin((Y - .6) * 1.05); half = .60 + .55 * np.exp(-((Y - 1.05) / .75) ** 2) + .62 * np.exp(-((Y - 4.75) / .85) ** 2); path = (np.abs(X[None] - way[:, None]) < half[:, None]) & (Y[:, None] < 6.05) & (Y[:, None] > .06); free = path | (H < .25); free[:, np.abs(X) > HX - .05] = False; free[(Y < .06) | (Y > LEN - .06)] = False; free[(Y[:, None] < .42) & (np.abs(X)[None] < .30)] = False
lab, n = ni.label(free); free = lab == lab[int(1.05 / .02), int((HX + 0) / .02)]; d = ni.distance_transform_edt(np.pad(free, 1))[1:-1, 1:-1] * .02; d = d[::2, ::2]; (d * 100).clip(0, 255).astype('u1').tofile(f'{P}/floor.bin')
# ---------------- shapes
G = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1); B, views, accs, nodes, meshes = b'', [], [], [], []
def push(a, t, target, ct=5126):
    global B; a = np.ascontiguousarray(a); B += b'\0' * (-len(B) % 4); views.append(dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes, target=target)); acc = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=t)
    if t == 'VEC3': acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    B += a.tobytes(); accs.append(acc); return len(accs) - 1
def mesh(name, p, n, *uv):
    A = np.round(np.concatenate([G(p), G(n), *uv], -1).reshape(-1, 6 + 2 * len(uv)), 5); A, inv = np.unique(A, axis=0, return_inverse=True); at = dict(POSITION=push(A[:, :3].astype('<f4'), 'VEC3', 34962), NORMAL=push(A[:, 3:6].astype('<f4'), 'VEC3', 34962)); [at.update({f'TEXCOORD_{k}': push(A[:, 6 + 2 * k:8 + 2 * k].astype('<f4'), 'VEC2', 34962)}) for k in range(len(uv))]; nodes.append(dict(name=name, mesh=len(meshes))); meshes.append(dict(name=name, primitives=[dict(attributes=at, indices=push(inv.ravel().astype('<u4'), 'SCALAR', 34963, 5125))]))
flip = lambda u: np.stack([u[..., 0], 1 - u[..., 1]], -1)
for i in sorted({q['id'] for q in J['pieces']} | {'gnome'}): z = np.load(f'{D}/low/{i}.npz'); mesh('I_' + i, z['p'], z['n'], flip(z['uv']))
z = np.load(f'{D}/room.npz')
for k, n in enumerate(z['names']):
    m = z['m'] == k
    if m.any(): mesh('R_' + str(n).split('_', 1)[1], z['p'][m], z['n'][m], flip(z['uv'][m]), flip(z['lm'][m]))
g = dict(asset=dict(version='2.0', generator='pack_messy.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, buffers=[dict(byteLength=len(B))], bufferViews=views, accessors=accs); j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); B += b'\0' * (-len(B) % 4); open(f'{ROOT}/public/assets/models/messy.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(B)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(B), 0x004E4942) + B)
# lightmap squares: x, y, size with y from the top, as pictures are read
for q in J['pieces']: x, y, w = q['lm']; q['lm'] = [x, J['LM'] - y - w, w]
json.dump(dict(pieces=J['pieces'], lamps=J['lamps'], order=J['order'], spots=J['spots'], LM=J['LM'], HOT=HOT, floor=[d.shape[1], d.shape[0]], hatch=J['hatch'], size=J['size']), open(f'{P}/messy.json', 'w'), separators=(',', ':')); print({f: round(os.path.getsize(f'{P}/{f}') / 1024) for f in os.listdir(P)}, 'glb', round(len(B) / 1024), 'free m2', free.sum() * .0004, [n['name'] for n in nodes if n['name'][0] == 'R'])
