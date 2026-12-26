"""Daifuku as he was first sculpted (commit b99ca70), with the few things the later wardrobe hangs on him (bell, cord, scarf, from 368bfa2).
Both come out of this repository's history: art/daifuku.glb. His markings are also given in the later form, so he can wear the other coats."""
import json, struct, subprocess; import numpy as np
T = {5126: ('f4', 4), 5125: ('u4', 4), 5123: ('u2', 2), 5121: ('u1', 1)}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
class Glb:
    def __init__(s, rev):
        d = subprocess.check_output(['git', 'show', f'{rev}:public/assets/models/raccoon.glb']); n = struct.unpack('<I', d[12:16])[0]; s.j = json.loads(d[20:20 + n]); s.b = d[28 + n:]
    def node(s, name): return next(n for n in s.j['nodes'] if n['name'] == name)
    def read(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; t, z = T[a['componentType']]; k = N[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or z * k
        return np.lib.stride_tricks.as_strided(np.frombuffer(s.b, 'u1', offset=o)[: (a['count'] - 1) * st + z * k], (a['count'], z * k), (st, 1)).copy().view(t).reshape(a['count'], k), a
    def mesh(s, name): return {k: s.read(v) for k, v in s.j['meshes'][s.node(name)['mesh']]['primitives'][0]['attributes'].items()}, s.read(s.j['meshes'][s.node(name)['mesh']]['primitives'][0]['indices'])
old, new = Glb('b99ca70'), Glb('368bfa2'); acc, views, nodes, meshes, blob = [], [], [], [], bytearray()
def put(v, like, target):
    v = np.ascontiguousarray(v); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': v.nbytes, 'target': target}); blob.extend(v.tobytes()); blob.extend(b'\0' * (-len(blob) % 4)); a = {k: like[k] for k in ('componentType', 'type', 'normalized') if k in like} | {'bufferView': len(views) - 1, 'count': len(v)}
    if target == 34962 and like['type'] == 'VEC3' and like['componentType'] == 5126: a |= {'min': v.min(0).tolist(), 'max': v.max(0).tolist()}
    acc.append(a); return len(acc) - 1
def near(a, b):
    out = np.empty(len(a), int)
    for i in range(0, len(a), 500): out[i:i + 500] = ((a[i:i + 500, None] - b[None]) ** 2).sum(2).argmin(1)
    return out
def add(g, name):
    at, ix = g.mesh(name)
    if name in ('RC_Body', 'RC_Arm', 'RC_Tail'):
        his, _ = new.mesh(name); p = at['POSITION'][0]; k = near(p, his['POSITION'][0])
        for x in ('_PAL', '_PAM'): at[x] = (his[x][0][k], his[x][1])
        if name == 'RC_Body':   # the hair under the headband was cut short in the sculpt; it is let grow, so that he can go without one
            f, a = at['_FUR']; b = his['_FUR'][0][k]; band = (p[:, 1] > .955) & (p[:, 1] < 1.12) & (np.abs(p[:, 0]) < .36); free = (p[:, 1] > .90) & (p[:, 1] < 1.19) & ~band; r = np.median(f[free] / np.maximum(b[free], 1e-4)); print('hair, his over the later', round(float(r), 3)); at['_FUR'] = (np.where(band[:, None], np.maximum(f, b * r), f).astype('f4'), a)
    n = {k: v for k, v in g.node(name).items() if k in ('name', 'translation', 'rotation', 'scale')}; n['mesh'] = len(meshes); nodes.append(n); meshes.append({'name': name, 'primitives': [{'attributes': {k: put(v, a, 34962) for k, (v, a) in at.items() if k != 'TEXCOORD_0' or name in ('RC_Apron', 'RC_Pocket')}, 'indices': put(ix[0], ix[1], 34963)}]})
for n in old.j['nodes']: add(old, n['name'])
for n in ('RC_CordA', 'RC_Bell', 'RC_BellRing', 'RC_BellSlit', 'RC_ScarfRing', 'RC_ScarfEnd'): add(new, n)
j = json.dumps({'asset': {'version': '2.0', 'generator': 'scripts/oldman.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open('art/daifuku.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob); print(len(nodes), 'parts', round((len(j) + len(blob)) / 1e6, 1), 'MB')
